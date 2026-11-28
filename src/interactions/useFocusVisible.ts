/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

// Portions of the code in this file are based on code from the focus-visible polyfill
// https://github.com/WICG/focus-visible

import { useEffect, useState } from 'preact/hooks';
import type { Inputs } from 'preact/hooks';
import type { PointerType } from '../types';
import { getActiveElement, getEventTarget, getOwnerDocument } from '../utils/domHelpers';
import { isVirtualClick } from '../utils/isVirtualEvent';
import { openLink } from '../utils/openLink';
import { isMac } from '../utils/platform';
import { setupTransitionTracking } from '../utils/runAfterTransition';
import { useIsSSR } from '../ssr/SSRProvider';
import { ignoreFocusEvent } from './preventFocus';

export type Modality = 'keyboard' | 'pointer' | 'virtual';
type HandlerEvent = PointerEvent | MouseEvent | KeyboardEvent | FocusEvent | null;
type Handler = (modality: Modality, event: HandlerEvent) => void;
export type FocusVisibleHandler = (isFocusVisible: boolean) => void;

export interface FocusVisibleProps {
  /** Whether the element is a text input. */
  isTextInput?: boolean;
  /** Whether the element will be auto focused. */
  autoFocus?: boolean;
}

export interface FocusVisibleResult {
  /** Whether keyboard focus is visible globally. */
  isFocusVisible: boolean;
}

let currentModality: Modality | null = null;
let currentPointerType: PointerType = 'keyboard';
const changeHandlers = new Set<Handler>();
const trackedWindows = new Map<Window, { teardown: () => void }>();
let hasEventBeforeFocus = false;
let hasBlurredWindowRecently = false;

// Only Tab or Esc keys will make focus visible on text input elements.
const FOCUS_VISIBLE_INPUT_KEYS: Record<string, boolean> = { Tab: true, Escape: true };

function triggerChangeHandlers(modality: Modality, event: HandlerEvent) {
  for (const handler of changeHandlers) handler(modality, event);
}

/** Whether a keyboard event is unmodified and could make keyboard focus styles visible. */
function isValidKey(event: KeyboardEvent) {
  // Control and Shift keys trigger when navigating back to the tab with keyboard.
  return !(
    event.metaKey ||
    (!isMac() && event.altKey) ||
    event.ctrlKey ||
    event.key === 'Control' ||
    event.key === 'Shift' ||
    event.key === 'Meta'
  );
}

function handleKeyboardEvent(event: KeyboardEvent) {
  hasEventBeforeFocus = true;
  if (!openLink.isOpening && isValidKey(event)) {
    currentModality = 'keyboard';
    currentPointerType = 'keyboard';
    triggerChangeHandlers('keyboard', event);
  }
}

function handlePointerEvent(event: PointerEvent | MouseEvent) {
  currentModality = 'pointer';
  currentPointerType =
    'pointerType' in event && event.pointerType ? (event.pointerType as PointerType) : 'mouse';
  if (event.type === 'mousedown' || event.type === 'pointerdown') {
    hasEventBeforeFocus = true;
    triggerChangeHandlers('pointer', event);
  }
}

function handleClickEvent(event: MouseEvent) {
  if (!openLink.isOpening && isVirtualClick(event)) {
    hasEventBeforeFocus = true;
    currentModality = 'virtual';
    currentPointerType = 'virtual';
  }
}

function handleFocusEvent(event: FocusEvent) {
  // Firefox fires two extra focus events when the user first clicks into an iframe:
  // first on the window, then on the document. We ignore these events so they don't
  // cause keyboard focus rings to appear.
  if (ignoreFocusEvent) return;
  const target = getEventTarget<EventTarget>(event);
  if (target === window || (target as Node).nodeType === 9 || !event.isTrusted) {
    if (target === window) hasBlurredWindowRecently = true;
    return;
  }

  // If a focus event occurs without a preceding keyboard or pointer event, switch to virtual
  // modality. This occurs, for example, when navigating a form with the next/previous buttons
  // on iOS.
  if (!hasEventBeforeFocus && !hasBlurredWindowRecently) {
    currentModality = 'virtual';
    currentPointerType = 'virtual';
    triggerChangeHandlers('virtual', event);
  }

  hasEventBeforeFocus = false;
  hasBlurredWindowRecently = false;
}

function handleWindowBlur() {
  if (ignoreFocusEvent) return;
  // When the window is blurred, reset state. This is necessary when tabbing out of the window,
  // for example, since a subsequent focus event won't be fired.
  hasEventBeforeFocus = false;
  hasBlurredWindowRecently = true;
}

function handleInvalidEvent(event: Event) {
  // Native form validation moves focus to the first invalid field, which is keyboard-like.
  const doc = getOwnerDocument(getEventTarget(event));
  const startingActiveElement = getActiveElement(doc);
  queueMicrotask(() => {
    if (getActiveElement(doc) !== startingActiveElement) setInteractionModality('keyboard');
  });
}

/** Sets up global listeners that track the current interaction modality for a window. */
function setupGlobalFocusEvents(element?: Element | null) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  setupTransitionTracking();
  const documentObject = getOwnerDocument(element);
  const windowObject = documentObject.defaultView;
  if (!windowObject || trackedWindows.has(windowObject)) return;

  // Programmatic focus() calls shouldn't affect the current input modality.
  // However, we need to detect other cases when a focus event occurs without
  // a preceding user event (e.g. screen reader focus). Overriding the focus
  // method on HTMLElement.prototype is a bit hacky, but works.
  const prototype = windowObject.HTMLElement.prototype;
  const focusDescriptor = Object.getOwnPropertyDescriptor(prototype, 'focus');
  const focus = prototype.focus;
  Reflect.defineProperty(prototype, 'focus', {
    configurable: true,
    writable: true,
    value: function (this: HTMLElement, options?: FocusOptions) {
      hasEventBeforeFocus = true;
      focus.call(this, options);
    },
  });

  documentObject.addEventListener('keydown', handleKeyboardEvent, true);
  documentObject.addEventListener('keyup', handleKeyboardEvent, true);
  documentObject.addEventListener('click', handleClickEvent, true);
  documentObject.addEventListener('invalid', handleInvalidEvent, true);
  // Register focus events on the window so they are sure to happen before Preact's handlers.
  windowObject.addEventListener('focus', handleFocusEvent, true);
  windowObject.addEventListener('blur', handleWindowBlur, false);
  documentObject.addEventListener('pointerdown', handlePointerEvent, true);
  documentObject.addEventListener('pointermove', handlePointerEvent, true);
  documentObject.addEventListener('pointerup', handlePointerEvent, true);
  if (typeof PointerEvent === 'undefined') {
    documentObject.addEventListener('mousedown', handlePointerEvent, true);
    documentObject.addEventListener('mousemove', handlePointerEvent, true);
    documentObject.addEventListener('mouseup', handlePointerEvent, true);
  }

  const teardown = () => {
    if (focusDescriptor) Reflect.defineProperty(prototype, 'focus', focusDescriptor);
    else Reflect.deleteProperty(prototype, 'focus');
    documentObject.removeEventListener('keydown', handleKeyboardEvent, true);
    documentObject.removeEventListener('keyup', handleKeyboardEvent, true);
    documentObject.removeEventListener('click', handleClickEvent, true);
    documentObject.removeEventListener('invalid', handleInvalidEvent, true);
    windowObject.removeEventListener('focus', handleFocusEvent, true);
    windowObject.removeEventListener('blur', handleWindowBlur, false);
    documentObject.removeEventListener('pointerdown', handlePointerEvent, true);
    documentObject.removeEventListener('pointermove', handlePointerEvent, true);
    documentObject.removeEventListener('pointerup', handlePointerEvent, true);
    documentObject.removeEventListener('mousedown', handlePointerEvent, true);
    documentObject.removeEventListener('mousemove', handlePointerEvent, true);
    documentObject.removeEventListener('mouseup', handlePointerEvent, true);
    trackedWindows.delete(windowObject);
  };

  // Clean up when the window is unloaded (e.g. an iframe navigates away).
  windowObject.addEventListener('beforeunload', teardown, { once: true });
  trackedWindows.set(windowObject, { teardown });
}

/**
 * Adds a window (i.e. an iframe) to the windows tracked for focus visibility. Pass an element
 * inside that window. The default window is tracked automatically. Returns a cleanup function.
 */
export function addWindowFocusTracking(element?: HTMLElement | null): () => void {
  const documentObject = getOwnerDocument(element);
  let loadListener: (() => void) | undefined;
  if (documentObject.readyState !== 'loading') {
    setupGlobalFocusEvents(element);
  } else {
    loadListener = () => setupGlobalFocusEvents(element);
    documentObject.addEventListener('DOMContentLoaded', loadListener);
  }

  return () => {
    if (loadListener) documentObject.removeEventListener('DOMContentLoaded', loadListener);
    const windowObject = documentObject.defaultView;
    if (windowObject) trackedWindows.get(windowObject)?.teardown();
  };
}

/** If true, keyboard focus is visible. */
export function isFocusVisible(): boolean {
  setupGlobalFocusEvents();
  return currentModality !== 'pointer';
}

/** The modality of the most recent user interaction, or `null` before any interaction. */
export function getInteractionModality(): Modality | null {
  setupGlobalFocusEvents();
  return currentModality;
}

/**
 * Overrides the current interaction modality, e.g. after moving focus programmatically in
 * response to a keyboard shortcut so focus rings show.
 */
export function setInteractionModality(modality: Modality): void {
  setupGlobalFocusEvents();
  currentModality = modality;
  currentPointerType = modality === 'pointer' ? 'mouse' : modality;
  triggerChangeHandlers(modality, null);
}

/** @private Resets the tracked modality without notifying listeners. Used by tests. */
export function resetInteractionModality(modality: Modality | null = null): void {
  currentModality = modality;
  currentPointerType = modality === 'pointer' ? 'mouse' : (modality ?? 'keyboard');
}

/** @private The pointer type of the most recent interaction. */
export function getPointerType(): PointerType {
  return currentPointerType;
}

/** Keeps state of the current modality. */
export function useInteractionModality(): Modality | null {
  setupGlobalFocusEvents();
  const [modality, setModality] = useState(currentModality);
  useEffect(() => {
    const handler = () => setModality(currentModality);
    changeHandlers.add(handler);
    return () => {
      changeHandlers.delete(handler);
    };
  }, []);

  return useIsSSR() ? null : modality;
}

const nonTextInputTypes = /* @__PURE__ */ new Set([
  'checkbox',
  'radio',
  'range',
  'color',
  'file',
  'image',
  'button',
  'submit',
  'reset',
]);

/**
 * When attached to a text input, typing should not show focus rings: only Tab and Escape (focus
 * navigation keys) count as keyboard focus events.
 */
function isKeyboardFocusEvent(isTextInput: boolean, modality: Modality, event: HandlerEvent) {
  const target = event ? getEventTarget<EventTarget>(event) : undefined;
  const doc = getOwnerDocument(target);
  const view = doc.defaultView ?? window;
  const activeElement = getActiveElement(doc);
  const textInput =
    isTextInput ||
    (activeElement instanceof view.HTMLInputElement &&
      !nonTextInputTypes.has(activeElement.type)) ||
    activeElement instanceof view.HTMLTextAreaElement ||
    (activeElement instanceof view.HTMLElement && activeElement.isContentEditable);
  return !(
    textInput &&
    modality === 'keyboard' &&
    event instanceof view.KeyboardEvent &&
    !FOCUS_VISIBLE_INPUT_KEYS[event.key]
  );
}

/** Manages focus visible state for the page, and subscribes individual components for updates. */
export function useFocusVisible(props: FocusVisibleProps = {}): FocusVisibleResult {
  const { isTextInput, autoFocus } = props;
  const [isFocusVisibleState, setFocusVisible] = useState(autoFocus || isFocusVisible());
  useFocusVisibleListener((value) => setFocusVisible(value), [isTextInput], { isTextInput });
  return { isFocusVisible: isFocusVisibleState };
}

/** Listens for modality changes and reports if focus is visible (i.e., modality is not pointer). */
export function useFocusVisibleListener(
  fn: FocusVisibleHandler,
  deps: Inputs,
  opts?: { enabled?: boolean; isTextInput?: boolean },
): void {
  setupGlobalFocusEvents();
  useEffect(() => {
    if (opts?.enabled === false) return;
    const handler: Handler = (modality, event) => {
      if (!isKeyboardFocusEvent(!!opts?.isTextInput, modality, event)) return;
      fn(isFocusVisible());
    };
    changeHandlers.add(handler);
    return () => {
      changeHandlers.delete(handler);
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
