/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { focusWithoutScrolling } from '../utils/focusWithoutScrolling';
import { getActiveElement, getEventTarget, nodeContains } from '../utils/domHelpers';
import { isFocusable } from '../utils/isFocusable';
import { cancelFrame, requestFrame } from '../utils/animationFrame';

/** True while `preventFocus` is suppressing focus events, so modality tracking ignores them. */
export let ignoreFocusEvent = false;

/**
 * Keeps focus where it is when the user presses `target` (e.g. preventFocusOnPress). Instead of
 * calling preventDefault on mousedown, which also blocks text selection and dragging, this lets
 * the browser move focus, swallows the resulting focus/blur events, and restores the previously
 * focused element.
 */
export function preventFocus(target: Element | null): (() => void) | undefined {
  // The browser focuses the nearest focusable ancestor, so find that first.
  while (target && !isFocusable(target)) target = target.parentElement;

  const doc = target?.ownerDocument ?? document;
  const view = doc.defaultView ?? window;
  const activeElement = getActiveElement(doc) as HTMLElement | null;
  if (!activeElement || activeElement === target) return;

  const targetRoot = target?.getRootNode();
  const root: EventTarget =
    targetRoot != null && targetRoot instanceof view.ShadowRoot ? targetRoot : view;

  const isFocusMovingToTarget = (focusTarget: Element | null) =>
    focusTarget === target || nodeContains(target, focusTarget);
  const isBlurFromActiveElement = (eventTarget: Element | null) =>
    eventTarget === activeElement || nodeContains(activeElement, eventTarget);

  ignoreFocusEvent = true;
  let isRefocusing = false;

  const onBlur = (event: Event) => {
    if (isBlurFromActiveElement(getEventTarget(event)) || isRefocusing) {
      event.stopImmediatePropagation();
    }
  };
  const onFocusOut = (event: Event) => {
    if (isBlurFromActiveElement(getEventTarget(event)) || isRefocusing) {
      event.stopImmediatePropagation();
      // If there was no focusable ancestor, focus moves to the body. Restore it immediately.
      if (!target && !isRefocusing) {
        isRefocusing = true;
        focusWithoutScrolling(activeElement);
        cleanup();
      }
    }
  };
  const onFocus = (event: Event) => {
    if (isFocusMovingToTarget(getEventTarget(event)) || isRefocusing) {
      event.stopImmediatePropagation();
    }
  };
  const onFocusIn = (event: Event) => {
    if (isFocusMovingToTarget(getEventTarget(event)) || isRefocusing) {
      event.stopImmediatePropagation();
      if (!isRefocusing) {
        isRefocusing = true;
        focusWithoutScrolling(activeElement);
        cleanup();
      }
    }
  };

  root.addEventListener('blur', onBlur, true);
  root.addEventListener('focusout', onFocusOut, true);
  root.addEventListener('focusin', onFocusIn, true);
  root.addEventListener('focus', onFocus, true);

  const cleanup = () => {
    cancelFrame(raf);
    root.removeEventListener('blur', onBlur, true);
    root.removeEventListener('focusout', onFocusOut, true);
    root.removeEventListener('focusin', onFocusIn, true);
    root.removeEventListener('focus', onFocus, true);
    ignoreFocusEvent = false;
    isRefocusing = false;
  };

  const raf = requestFrame(cleanup);
  return cleanup;
}
