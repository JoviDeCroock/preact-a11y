/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type {
  JSX,
  TargetedKeyboardEvent,
  TargetedMouseEvent,
  TargetedPointerEvent,
} from '../preactTypes';
import { useEffect, useRef } from 'preact/hooks';
import type { PointerType } from '../types';
import {
  getItemInteractionModel,
  selectItem,
  type CollectionSelectionManager,
  type ItemInteractionModel,
  type SelectionModifiers,
} from './selection';

export const LONG_PRESS_THRESHOLD_MS = 500;

/** Name of the attribute that marks an element as handling synthetic collection key presses. */
export const ITEM_PRESS_ATTRIBUTE = 'data-collection-item';

export interface SelectableItemOptions {
  key: string;
  selectionManager?: CollectionSelectionManager;
  isDisabled?: boolean;
  /** The item's action (onAction). */
  onAction?: () => void;
  /** Called when a pointer press should move collection focus to this item. */
  onFocus?: () => void;
  /** Presses on these targets (e.g. interactive children) are ignored. */
  shouldIgnoreTarget?: (target: EventTarget | null, item: HTMLElement) => boolean;
}

export interface SelectableItemResult extends ItemInteractionModel {
  itemProps: JSX.HTMLAttributes<HTMLElement>;
}

function modifiers(
  event: Pick<KeyboardEvent, 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'>,
  pointerType: PointerType,
): SelectionModifiers {
  return {
    pointerType,
    shiftKey: event.shiftKey,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    altKey: event.altKey,
  };
}

/**
 * Pointer, touch and keyboard press semantics for one item of a selectable collection, adapted
 * from React Aria's `useSelectableItem`. Keyboard presses are delivered by the collection as a
 * non-bubbling synthetic `keydown` dispatched on the focused item element.
 */
export function useSelectableItem(options: SelectableItemOptions): SelectableItemResult {
  const { selectionManager: manager, key } = options;
  const model = getItemInteractionModel(manager, key, {
    isDisabled: options.isDisabled,
    hasAction: Boolean(options.onAction),
  });
  const pointer = useRef<PointerType | null>(null);
  const lastPointer = useRef<PointerType | null>(null);
  const suppressClick = useRef(false);
  const longPressEnabled = Boolean(manager) && model.hasAction && model.allowsSelection;

  // Long pressing with touch when actions are primary selects the item and switches the
  // collection to toggle selection ("selection mode"), like React Aria's useLongPress usage.
  const longPress = useRef<{
    id: number;
    x: number;
    y: number;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);
  const latest = useRef({ manager, key, onFocus: options.onFocus });
  latest.current = { manager, key, onFocus: options.onFocus };
  function cancelLongPress() {
    if (longPress.current) clearTimeout(longPress.current.timer);
    longPress.current = null;
  }
  useEffect(() => cancelLongPress, []);

  function ignored(event: Event & { currentTarget: EventTarget | null }) {
    return Boolean(options.shouldIgnoreTarget?.(event.target, event.currentTarget as HTMLElement));
  }

  function performAction() {
    options.onAction?.();
  }

  const itemProps: JSX.HTMLAttributes<HTMLElement> = {
    [ITEM_PRESS_ATTRIBUTE]: '',
    onPointerDown(event: TargetedPointerEvent<HTMLElement>) {
      if (ignored(event)) return;
      pointer.current = (event.pointerType || 'mouse') as PointerType;
      suppressClick.current = false;
      cancelLongPress();
      if (!longPressEnabled || pointer.current !== 'touch' || event.button > 0) return;
      longPress.current = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        timer: setTimeout(() => {
          longPress.current = null;
          const current = latest.current;
          if (!current.manager) return;
          suppressClick.current = true;
          current.onFocus?.();
          selectItem(current.manager, current.key, { pointerType: 'touch' });
          current.manager.setSelectionBehavior('toggle');
        }, LONG_PRESS_THRESHOLD_MS),
      };
    },
    onPointerMove(event: TargetedPointerEvent<HTMLElement>) {
      const press = longPress.current;
      if (
        press &&
        press.id === event.pointerId &&
        Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10
      ) {
        cancelLongPress();
      }
    },
    onPointerUp(event: TargetedPointerEvent<HTMLElement>) {
      if (longPress.current?.id === event.pointerId) cancelLongPress();
    },
    onPointerCancel() {
      cancelLongPress();
    },
    onContextMenu(event: TargetedMouseEvent<HTMLElement>) {
      // Touch long press opens the context menu on some platforms.
      if (suppressClick.current) event.preventDefault();
    },
    onClick(event: TargetedMouseEvent<HTMLElement>) {
      if (ignored(event)) return;
      const pointerType: PointerType =
        pointer.current ?? (event.detail === 0 ? 'virtual' : 'mouse');
      pointer.current = null;
      lastPointer.current = pointerType;
      if (suppressClick.current) {
        suppressClick.current = false;
        return;
      }
      if (options.isDisabled || manager?.isDisabled(key)) return;
      options.onFocus?.();
      if (!manager) {
        performAction();
        return;
      }
      if (pointerType === 'mouse' || pointerType === 'keyboard') {
        if (model.hasPrimaryAction) performAction();
        else if (model.allowsSelection) selectItem(manager, key, modifiers(event, pointerType));
      } else if (model.hasAction) performAction();
      else if (model.allowsSelection) selectItem(manager, key, modifiers(event, pointerType));
    },
    onDblClick(event: TargetedMouseEvent<HTMLElement>) {
      if (ignored(event) || !model.hasSecondaryAction || lastPointer.current !== 'mouse') return;
      event.preventDefault();
      performAction();
    },
    onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
      if (event.target !== event.currentTarget || !manager) return;
      if (event.key !== ' ' && event.key !== 'Enter') return;
      // Don't act while an IME is composing text, and activate once per key press.
      if (event.isComposing) return;
      if (event.repeat) {
        event.preventDefault();
        return;
      }
      if (model.allowsSelection && (!model.allowsActions || event.key === ' ')) {
        event.preventDefault();
        selectItem(manager, key, modifiers(event, 'keyboard'));
      } else if (event.key === 'Enter' && model.hasAction) {
        event.preventDefault();
        performAction();
      } else if (event.key === ' ' && model.allowsActions) {
        // Space never triggers actions; consume it so the page does not scroll.
        event.preventDefault();
      }
    },
  };

  return { itemProps, ...model };
}

/**
 * Delivers a Space/Enter press on the collection to the focused item element. Returns true when
 * the item handled it.
 */
export function pressFocusedItem(
  item: HTMLElement | undefined,
  event: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'> &
    Partial<Pick<KeyboardEvent, 'repeat' | 'isComposing'>>,
): boolean {
  if (!item || !item.hasAttribute(ITEM_PRESS_ATTRIBUTE)) return false;
  const synthetic = new KeyboardEvent('keydown', {
    key: event.key,
    shiftKey: event.shiftKey,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    altKey: event.altKey,
    repeat: event.repeat ?? false,
    isComposing: event.isComposing ?? false,
    bubbles: false,
    cancelable: true,
  });
  item.dispatchEvent(synthetic);
  return synthetic.defaultPrevented;
}
