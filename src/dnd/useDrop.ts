/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject, TargetedDragEvent } from '../preactTypes';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useLocalizedStringFormatter } from '../i18n/localizedStrings';
import {
  getGlobalAllowedOperations,
  operationsForEffectAllowed,
  readFromDataTransfer,
  setGlobalDropEffect,
} from './dataTransfer';
import { DND_PACKAGE, dndStrings, type DndStringKey } from './intlStrings';
import {
  completeKeyboardDrop,
  getKeyboardDragSession,
  registerKeyboardDropTarget,
  useKeyboardDragSession,
  type KeyboardDropTarget,
} from './keyboardManager';
import type { DragModality } from './modality';
import {
  DragTypes,
  type DropActivateEvent,
  type DropEnterEvent,
  type DropEvent,
  type DropExitEvent,
  type DropMoveEvent,
  type DropOperation,
} from './types';
import { useDescription } from './useDescription';

export interface DropOptions {
  ref: RefObject<HTMLElement>;
  getDropOperation?: (types: DragTypes, allowedOperations: DropOperation[]) => DropOperation;
  getDropOperationForPoint?: (
    types: DragTypes,
    allowedOperations: DropOperation[],
    x: number,
    y: number,
  ) => DropOperation;
  onDropEnter?: (event: DropEnterEvent) => void;
  onDropMove?: (event: DropMoveEvent) => void;
  onDropActivate?: (event: DropActivateEvent) => void;
  onDropExit?: (event: DropExitEvent) => void;
  onDrop?: (event: DropEvent) => void;
  hasDropButton?: boolean;
  isDisabled?: boolean;
}

export interface DropResult {
  dropProps: DropDOMProps;
  isDropTarget: boolean;
  dropButtonProps?: JSX.ButtonHTMLAttributes<HTMLButtonElement> & {
    'data-preact-a11y-drop-button': true;
  };
}

type DropDOMProps = Pick<
  JSX.HTMLAttributes<HTMLElement>,
  | 'aria-describedby'
  | 'onClick'
  | 'onDragEnter'
  | 'onDragLeave'
  | 'onDragOver'
  | 'onDrop'
  | 'onKeyDown'
  | 'tabIndex'
>;

/** Internal keyboard-session hooks used by collection drop targets. */
export interface KeyboardDropExtras {
  getOperation?: (types: DragTypes, allowedOperations: DropOperation[]) => DropOperation;
  onKeyDown?: (event: KeyboardEvent) => boolean;
  collection?: KeyboardDropTarget['collection'];
  activateButtonRef?: RefObject<HTMLElement>;
}

const DROP_ACTIVATE_TIMEOUT = 800;

const DROP_MESSAGES: Record<DragModality, DndStringKey> = {
  keyboard: 'dropDescriptionKeyboard',
  touch: 'dropDescriptionTouch',
  virtual: 'dropDescriptionVirtual',
};

function isMac() {
  if (typeof navigator === 'undefined') return false;
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform;
  return /^Mac/i.test(platform ?? '');
}

function isIPad() {
  if (typeof navigator === 'undefined') return false;
  return /^iPad/i.test(navigator.platform) || (isMac() && navigator.maxTouchPoints > 1);
}

/** Native allowed operations, narrowed by the source's allowed operations and modifier keys. */
function getAllowedOperations(event: DragEvent): DropOperation[] {
  let allowed = operationsForEffectAllowed(event.dataTransfer?.effectAllowed);
  const global = getGlobalAllowedOperations();
  // Some browsers report effectAllowed incorrectly; trust what an in-page useDrag negotiated.
  if (global) allowed = allowed.filter((operation) => global.includes(operation));

  const modifiers = new Set<DropOperation>();
  if (isMac()) {
    if (event.altKey) modifiers.add('copy');
    if (event.ctrlKey && !isIPad()) modifiers.add('link');
    if (event.metaKey) modifiers.add('move');
  } else {
    if (event.altKey) modifiers.add('link');
    if (event.shiftKey) modifiers.add('move');
    if (event.ctrlKey) modifiers.add('copy');
  }
  return modifiers.size ? allowed.filter((operation) => modifiers.has(operation)) : allowed;
}

function effectFor(operation: DropOperation): DataTransfer['dropEffect'] {
  return operation === 'cancel' ? 'none' : operation;
}

function clampOperation(operation: DropOperation, allowed: DropOperation[]): DropOperation {
  return operation !== 'cancel' && allowed.includes(operation) ? operation : 'cancel';
}

function accept(event: DragEvent) {
  event.preventDefault();
  event.stopPropagation();
}

/** Adds native pointer drop handling and keyboard-operable drop-target navigation. */
export function useDrop(options: DropOptions): DropResult {
  return useDropInternal(options);
}

export function useDropInternal(options: DropOptions, extras?: KeyboardDropExtras): DropResult {
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const extrasRef = useRef(extras);
  extrasRef.current = extras;
  const [isDropTarget, setDropTarget] = useState(false);
  const stringFormatter = useLocalizedStringFormatter(dndStrings, DND_PACKAGE);
  const sessionModality = useKeyboardDragSession();
  const descriptionProps = useDescription(
    sessionModality && !options.isDisabled
      ? stringFormatter.format(DROP_MESSAGES[sessionModality])
      : undefined,
  );
  const state = useRef({
    x: Number.NaN,
    y: Number.NaN,
    allowedKey: '',
    dragOverElements: new Set<EventTarget>(),
    dropEffect: 'none' as DataTransfer['dropEffect'],
    activationTimer: undefined as ReturnType<typeof setTimeout> | undefined,
  }).current;

  const pointerOperation = (event: DragEvent, allowed: DropOperation[]) => {
    const current = optionsRef.current;
    const types = new DragTypes(event.dataTransfer!);
    let operation: DropOperation = allowed[0] ?? 'cancel';
    if (current.getDropOperation) operation = current.getDropOperation(types, allowed);
    if (current.getDropOperationForPoint) {
      operation = current.getDropOperationForPoint(
        types,
        allowed,
        event.clientX ?? 0,
        event.clientY ?? 0,
      );
    }
    return { types, operation: clampOperation(operation, allowed) };
  };

  const eventBase = (event: DragEvent, types: DragTypes) => ({
    x: event.clientX ?? 0,
    y: event.clientY ?? 0,
    types,
    dropOperation: (state.dropEffect === 'none' ? 'cancel' : state.dropEffect) as DropOperation,
  });

  const clearTimer = () => {
    if (state.activationTimer) clearTimeout(state.activationTimer);
    state.activationTimer = undefined;
  };

  const fireEnter = (event: DragEvent, types: DragTypes) => {
    setDropTarget(true);
    optionsRef.current.onDropEnter?.({ type: 'dropenter', ...eventBase(event, types) });
  };

  const fireExit = (event: DragEvent, types: DragTypes) => {
    setDropTarget(false);
    optionsRef.current.onDropExit?.({ type: 'dropexit', ...eventBase(event, types) });
  };

  const dropProps: DropDOMProps = {
    onDragEnter(event: TargetedDragEvent<HTMLElement>) {
      if (optionsRef.current.isDisabled || !event.dataTransfer) return;
      state.dragOverElements.add(event.target!);
      if (state.dragOverElements.size > 1) {
        // Entering a child of an element that is already being dragged over.
        if (state.dropEffect !== 'none') {
          accept(event);
          event.dataTransfer.dropEffect = state.dropEffect;
        }
        return;
      }
      const allowed = getAllowedOperations(event);
      const { types, operation } = pointerOperation(event, allowed);
      state.x = event.clientX;
      state.y = event.clientY;
      state.allowedKey = allowed.join();
      state.dropEffect = effectFor(operation);
      event.dataTransfer.dropEffect = state.dropEffect;
      if (operation === 'cancel') return;
      accept(event);
      fireEnter(event, types);
    },
    onDragOver(event: TargetedDragEvent<HTMLElement>) {
      if (optionsRef.current.isDisabled || !event.dataTransfer) return;
      const allowed = getAllowedOperations(event);
      const allowedKey = allowed.join();
      if (
        event.clientX === state.x &&
        event.clientY === state.y &&
        allowedKey === state.allowedKey
      ) {
        event.dataTransfer.dropEffect = state.dropEffect;
        if (state.dropEffect !== 'none') accept(event);
        return;
      }
      state.x = event.clientX;
      state.y = event.clientY;
      state.allowedKey = allowedKey;
      const previous = state.dropEffect;
      const { types, operation } = pointerOperation(event, allowed);
      state.dropEffect = effectFor(operation);
      event.dataTransfer.dropEffect = state.dropEffect;
      if (state.dropEffect !== 'none') accept(event);

      if (state.dropEffect === 'none' && previous !== 'none') fireExit(event, types);
      else if (state.dropEffect !== 'none' && previous === 'none') fireEnter(event, types);

      clearTimer();
      if (state.dropEffect === 'none') return;
      optionsRef.current.onDropMove?.({ type: 'dropmove', ...eventBase(event, types) });
      if (optionsRef.current.onDropActivate) {
        const activateEvent: DropActivateEvent = {
          type: 'dropactivate',
          ...eventBase(event, types),
        };
        state.activationTimer = setTimeout(() => {
          state.activationTimer = undefined;
          optionsRef.current.onDropActivate?.(activateEvent);
        }, DROP_ACTIVATE_TIMEOUT);
      }
    },
    onDragLeave(event: TargetedDragEvent<HTMLElement>) {
      if (optionsRef.current.isDisabled) return;
      const target = event.target!;
      state.dragOverElements.delete(target);
      if (target === event.currentTarget) {
        // Some browsers skip dragleave for children (e.g. when they are removed); prune them.
        for (const element of state.dragOverElements) {
          if (!(element instanceof Node) || !event.currentTarget.contains(element)) {
            state.dragOverElements.delete(element);
          }
        }
      }
      if (state.dragOverElements.size > 0) {
        if (state.dropEffect !== 'none') accept(event);
        return;
      }
      clearTimer();
      if (state.dropEffect !== 'none') {
        accept(event);
        fireExit(event, new DragTypes(event.dataTransfer ?? []));
      }
      state.dropEffect = 'none';
      state.x = state.y = Number.NaN;
    },
    onDrop(event: TargetedDragEvent<HTMLElement>) {
      if (optionsRef.current.isDisabled || !event.dataTransfer) return;
      let types = new DragTypes(event.dataTransfer);
      if (state.dropEffect === 'none') {
        const result = pointerOperation(event, getAllowedOperations(event));
        types = result.types;
        state.dropEffect = effectFor(result.operation);
      }
      if (state.dropEffect === 'none') return;
      accept(event);
      setGlobalDropEffect(state.dropEffect);
      const base = eventBase(event, types);
      optionsRef.current.onDrop?.({
        type: 'drop',
        ...base,
        items: readFromDataTransfer(event.dataTransfer),
      });
      state.dragOverElements.clear();
      clearTimer();
      fireExit(event, types);
      state.dropEffect = 'none';
      state.x = state.y = Number.NaN;
    },
  };

  const { ref } = options;
  const keyboardTargetRef = useRef<KeyboardDropTarget | undefined>(undefined);
  useEffect(() => {
    if (options.isDisabled) return;
    const keyboardOperation = (types: DragTypes, allowed: DropOperation[]): DropOperation => {
      const current = optionsRef.current;
      if (current.isDisabled) return 'cancel';
      const extra = extrasRef.current?.getOperation;
      const operation = extra
        ? extra(types, allowed)
        : current.getDropOperation
          ? current.getDropOperation(types, allowed)
          : (allowed[0] ?? 'cancel');
      return clampOperation(operation, allowed);
    };
    const keyboardBase = (x: number, y: number) => {
      const session = getKeyboardDragSession();
      const types = session?.types ?? new DragTypes([]);
      return {
        x,
        y,
        types,
        dropOperation: session ? keyboardOperation(types, session.allowedOperations) : 'cancel',
      };
    };
    const target: KeyboardDropTarget = {
      ref,
      get activateButtonRef() {
        return extrasRef.current?.activateButtonRef;
      },
      get collection() {
        return extrasRef.current?.collection;
      },
      focus() {
        const element = ref.current;
        const button = element?.matches('[data-preact-a11y-drop-button]')
          ? element
          : element?.querySelector<HTMLElement>('[data-preact-a11y-drop-button]');
        (button ?? element)?.focus();
      },
      getOperation: keyboardOperation,
      enter(x, y) {
        setDropTarget(true);
        optionsRef.current.onDropEnter?.({ type: 'dropenter', ...keyboardBase(x, y) });
      },
      exit(x, y) {
        setDropTarget(false);
        optionsRef.current.onDropExit?.({ type: 'dropexit', ...keyboardBase(x, y) });
      },
      activate(x, y) {
        optionsRef.current.onDropActivate?.({ type: 'dropactivate', ...keyboardBase(x, y) });
      },
      drop(items, operation, x, y) {
        const types = new DragTypes(
          items.flatMap((item) => (item.kind === 'text' ? [...item.types] : [])),
        );
        optionsRef.current.onDrop?.({ type: 'drop', items, types, dropOperation: operation, x, y });
      },
      onKeyDown(event) {
        return extrasRef.current?.onKeyDown?.(event) ?? false;
      },
    };
    keyboardTargetRef.current = target;
    const unregister = registerKeyboardDropTarget(target);
    return () => {
      keyboardTargetRef.current = undefined;
      unregister();
    };
  }, [ref, options.isDisabled]);

  useEffect(() => clearTimer, []);

  if (!options.hasDropButton) {
    Object.assign(dropProps, descriptionProps);
    // Mobile Safari only dispatches document-level clicks for elements with a click handler.
    dropProps.onClick = () => {};
    dropProps.tabIndex = options.isDisabled ? undefined : 0;
  }

  return {
    dropProps,
    isDropTarget,
    dropButtonProps: options.hasDropButton
      ? {
          ...descriptionProps,
          'aria-label': 'Drop',
          'data-preact-a11y-drop-button': true,
          disabled: options.isDisabled,
          type: 'button',
          onClick: () => {
            // Keyboard sessions handle clicks at the document level; this covers programmatic use.
            if (keyboardTargetRef.current) completeKeyboardDrop(keyboardTargetRef.current);
          },
        }
      : undefined,
  };
}
