/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type {
  JSX,
  RefObject,
  TargetedKeyboardEvent,
  TargetedMouseEvent,
  TargetedPointerEvent,
} from '../preactTypes';
import { useEffect, useRef } from 'preact/hooks';
import type { PointerType } from '../types';

export type MenuSelectionMode = 'none' | 'single' | 'multiple';

/** Describes how a menu item action was triggered, used to decide whether the menu closes. */
export interface MenuActionInteraction {
  pointerType: PointerType;
  /** The keyboard key that triggered the action, when `pointerType` is `'keyboard'`. */
  key?: string;
}

export interface AriaMenuProps {
  /** The DOM id of the item that currently has virtual focus (`aria-activedescendant`). */
  focusedKey?: string;
  /**
   * Whether to focus the menu when it mounts. `'first'`/`'last'` also move virtual focus to the
   * first/last item (or the first checked item); `true` focuses the menu without focusing an item.
   */
  autoFocus?: boolean | 'first' | 'last';
  isDisabled?: boolean;
  /** Whether keyboard navigation wraps around at the start and end. @default true */
  shouldFocusWrap?: boolean;
  /** Whether typeahead is disabled. */
  disallowTypeAhead?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  onFocusedKeyChange?: (key: string) => void;
  onAction?: (key: string, interaction?: MenuActionInteraction) => void;
  onClose?: () => void;
  onKeyDown?: (event: TargetedKeyboardEvent<HTMLElement>) => void;
}

const TYPEAHEAD_TIMEOUT = 1000;

/** Items owned by this menu (not by a nested submenu), excluding disabled items. */
export function getMenuItems(menu: HTMLElement, includeDisabled = false): HTMLElement[] {
  return Array.from(menu.querySelectorAll<HTMLElement>('[role^="menuitem"]')).filter(
    (item) =>
      item.closest('[role="menu"]') === menu &&
      (includeDisabled || item.getAttribute('aria-disabled') !== 'true'),
  );
}

function itemText(item: HTMLElement) {
  return (item.dataset.textValue ?? item.textContent ?? '').trim().toLocaleLowerCase();
}

function findItem(menu: HTMLElement, key: string | undefined) {
  if (!key) return undefined;
  return getMenuItems(menu, true).find((item) => item.dataset.key === key || item.id === key);
}

function initialItem(items: HTMLElement[], strategy: boolean | 'first' | 'last' | undefined) {
  const checked = items.find((item) => item.getAttribute('aria-checked') === 'true');
  if (checked) return checked;
  return strategy === 'last' ? items.at(-1) : items[0];
}

export function useMenu(props: AriaMenuProps, ref: RefObject<HTMLElement>) {
  const search = useRef('');
  const lastTypeTime = useRef(0);
  const shouldFocusWrap = props.shouldFocusWrap ?? true;

  function focusItem(item: HTMLElement | undefined) {
    const key = item?.dataset.key;
    if (!key) return;
    props.onFocusedKeyChange?.(key);
    item.scrollIntoView?.({ block: 'nearest' });
  }

  useEffect(() => {
    const menu = ref.current;
    if (!menu || !props.autoFocus || props.isDisabled) return;
    if (!props.focusedKey && props.autoFocus !== true) {
      focusItem(initialItem(getMenuItems(menu), props.autoFocus));
    }
    menu.focus({ preventScroll: true });
    // Only on mount and when the requested focus strategy changes.
  }, [props.autoFocus, ref]);

  function typeahead(
    event: TargetedKeyboardEvent<HTMLElement>,
    items: HTMLElement[],
    current: number,
  ) {
    const now = performance.now();
    search.current =
      now - lastTypeTime.current > TYPEAHEAD_TIMEOUT ? event.key : search.current + event.key;
    lastTypeTime.current = now;
    const query = search.current.toLocaleLowerCase();
    // Keep the current item while it still matches a growing search string.
    const start = search.current.length > 1 ? Math.max(0, current) : Math.max(0, current + 1);
    const ordered = [...items.slice(start), ...items.slice(0, start)];
    const match = ordered.find((item) => itemText(item).startsWith(query));
    event.preventDefault();
    if (match) focusItem(match);
  }

  function isTypingAhead() {
    return (
      search.current.length > 0 && performance.now() - lastTypeTime.current <= TYPEAHEAD_TIMEOUT
    );
  }

  function onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
    props.onKeyDown?.(event);
    const menu = ref.current;
    if (props.isDisabled || !menu || event.defaultPrevented) return;
    // Keyboard events from nested submenus bubble through the parent menu; ignore them.
    const target = event.target as Element | null;
    if (target && target !== menu && target.closest?.('[role="menu"]') !== menu) return;

    const items = getMenuItems(menu);
    const current = items.findIndex(
      (item) => item.dataset.key === props.focusedKey || item.id === props.focusedKey,
    );
    const focused = findItem(menu, props.focusedKey);

    // Give the focused item a chance to handle keys first (for example submenu triggers).
    if (
      focused &&
      (event.key === 'ArrowRight' ||
        event.key === 'ArrowLeft' ||
        event.key === 'Enter' ||
        (event.key === ' ' && !isTypingAhead()))
    ) {
      const forwarded = new KeyboardEvent('keydown', {
        key: event.key,
        altKey: event.altKey,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
        cancelable: true,
      });
      if (!focused.dispatchEvent(forwarded)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
    }

    switch (event.key) {
      case 'ArrowUp': {
        event.preventDefault();
        if (current < 0) focusItem(items.at(-1));
        else if (current > 0) focusItem(items[current - 1]);
        else if (shouldFocusWrap) focusItem(items.at(-1));
        return;
      }
      case 'ArrowDown': {
        event.preventDefault();
        if (current < 0) focusItem(items[0]);
        else if (current < items.length - 1) focusItem(items[current + 1]);
        else if (shouldFocusWrap) focusItem(items[0]);
        return;
      }
      case 'Home':
      case 'PageUp':
        event.preventDefault();
        focusItem(items[0]);
        return;
      case 'End':
      case 'PageDown':
        event.preventDefault();
        focusItem(items.at(-1));
        return;
      case 'Escape':
        event.preventDefault();
        props.onClose?.();
        return;
      case 'Tab':
        props.onClose?.();
        return;
    }

    if (event.key === ' ' && isTypingAhead() && !props.disallowTypeAhead) {
      typeahead(event, items, current);
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!focused || focused.getAttribute('aria-disabled') === 'true') return;
      if (focused instanceof HTMLAnchorElement && event.key === 'Enter') {
        // Native link activation; the item's click handler performs the action.
        focused.click();
        return;
      }
      props.onAction?.(focused.dataset.key ?? props.focusedKey!, {
        pointerType: 'keyboard',
        key: event.key,
      });
      return;
    }

    if (
      !props.disallowTypeAhead &&
      event.key.length === 1 &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.isComposing
    ) {
      typeahead(event, items, current);
    }
  }

  return {
    menuProps: {
      role: 'menu' as const,
      tabIndex: props.isDisabled ? undefined : 0,
      'aria-activedescendant': props.focusedKey,
      'aria-disabled': props.isDisabled || undefined,
      'aria-label': props['aria-label'],
      'aria-labelledby': props['aria-labelledby'],
      'aria-describedby': props['aria-describedby'],
      onKeyDown,
      onFocus(event: FocusEvent) {
        const menu = ref.current;
        if (props.focusedKey || props.autoFocus === true || !menu || event.target !== menu) return;
        focusItem(initialItem(getMenuItems(menu), props.autoFocus));
      },
    } satisfies JSX.HTMLAttributes<HTMLElement>,
  };
}

export interface AriaMenuItemProps {
  id: string;
  key: string;
  /** Explicit item role. When omitted, the role is derived from `selectionMode`. */
  type?: 'item' | 'checkbox' | 'radio';
  /** The selection mode of the parent menu, used to derive the item role. */
  selectionMode?: MenuSelectionMode;
  isSelected?: boolean;
  isDisabled?: boolean;
  /** A string representation of the item, used for typeahead. */
  textValue?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-haspopup'?: 'menu' | 'dialog';
  'aria-expanded'?: boolean;
  'aria-controls'?: string;
  onAction?: (key: string, interaction?: MenuActionInteraction) => void;
  onFocus?: (key: string) => void;
}

function itemRole(props: AriaMenuItemProps) {
  if (props['aria-haspopup']) return 'menuitem' as const;
  const type =
    props.type ??
    (props.selectionMode === 'multiple'
      ? 'checkbox'
      : props.selectionMode === 'single'
        ? 'radio'
        : 'item');
  return type === 'checkbox'
    ? ('menuitemcheckbox' as const)
    : type === 'radio'
      ? ('menuitemradio' as const)
      : ('menuitem' as const);
}

export function useMenuItem(props: AriaMenuItemProps) {
  const role = itemRole(props);
  const selectable = role !== 'menuitem';
  const isTrigger = !!props['aria-haspopup'];
  const pointerDown = useRef<PointerType | undefined>(undefined);

  return {
    menuItemProps: {
      id: props.id,
      role,
      'data-text-value': props.textValue,
      'aria-checked': selectable ? (props.isSelected ?? false) : undefined,
      'aria-disabled': props.isDisabled || undefined,
      'aria-label': props['aria-label'],
      'aria-describedby': props['aria-describedby'],
      'aria-haspopup': props['aria-haspopup'],
      'aria-expanded': isTrigger ? !!props['aria-expanded'] : undefined,
      'aria-controls': props['aria-controls'],
      onPointerDown(event: TargetedPointerEvent<HTMLElement>) {
        pointerDown.current = (event.pointerType || 'mouse') as PointerType;
      },
      onPointerUp(event: TargetedPointerEvent<HTMLElement>) {
        // Press-drag-release: a mouse press that started outside the item (for example on the
        // menu trigger) and is released over it activates the item.
        const started = pointerDown.current;
        pointerDown.current = undefined;
        if (started || props.isDisabled || isTrigger) return;
        if (event.pointerType === 'mouse' && event.button === 0) {
          props.onAction?.(props.key, { pointerType: 'mouse' });
        }
      },
      onClick(event: TargetedMouseEvent<HTMLElement>) {
        const pointerType = pointerDown.current ?? (event.detail === 0 ? 'virtual' : 'mouse');
        pointerDown.current = undefined;
        if (props.isDisabled) {
          event.preventDefault();
          return;
        }
        if (isTrigger) return;
        props.onAction?.(props.key, { pointerType });
      },
      onPointerMove(event: TargetedPointerEvent<HTMLElement>) {
        if (!props.isDisabled && event.pointerType !== 'touch') props.onFocus?.(props.key);
      },
    } satisfies JSX.HTMLAttributes<HTMLElement> & Record<`data-${string}`, unknown>,
  };
}
