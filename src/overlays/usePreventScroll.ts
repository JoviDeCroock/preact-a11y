/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { useLayoutEffect } from 'preact/hooks';
import { isIOS, isWebKit } from './focusUtils';

export interface PreventScrollOptions {
  /** Whether the scroll lock is disabled. */
  isDisabled?: boolean;
}

// The number of active usePreventScroll calls; the page style is restored when it reaches zero.
let preventScrollCount = 0;
let restore: (() => void) | undefined;

/**
 * Prevents scrolling on the document body on mount, and restores it on unmount. Also ensures that
 * content does not shift due to the scrollbar disappearing. Nested calls are reference counted.
 */
export function usePreventScroll(options: PreventScrollOptions = {}) {
  const { isDisabled } = options;
  useLayoutEffect(() => {
    if (isDisabled || typeof document === 'undefined') return;
    preventScrollCount++;
    if (preventScrollCount === 1) {
      restore = isIOS() && isWebKit() ? preventScrollMobileWebKit() : preventScrollStandard();
    }
    return () => {
      preventScrollCount--;
      if (preventScrollCount === 0) {
        restore?.();
        restore = undefined;
      }
    };
  }, [isDisabled]);
}

function setStyle(element: HTMLElement, property: string, value: string) {
  const previous = element.style.getPropertyValue(property);
  const priority = element.style.getPropertyPriority(property);
  element.style.setProperty(property, value);
  return () => {
    if (previous) element.style.setProperty(property, previous, priority);
    else element.style.removeProperty(property);
  };
}

function chain(...callbacks: Array<false | undefined | (() => void)>) {
  return () => {
    for (const callback of callbacks) if (callback) callback();
  };
}

// For most browsers, set `overflow: hidden` on the root element and reserve the scrollbar space so
// the page does not shift.
function preventScrollStandard() {
  const root = document.documentElement;
  const scrollbarWidth = window.innerWidth - root.clientWidth;
  return chain(
    scrollbarWidth > 0 &&
      ('scrollbarGutter' in root.style
        ? setStyle(root, 'scrollbar-gutter', 'stable')
        : setStyle(root, 'padding-right', `${scrollbarWidth}px`)),
    setStyle(root, 'overflow', 'hidden'),
  );
}

function isScrollable(node: Element) {
  const style = window.getComputedStyle(node);
  return /(auto|scroll)/.test(style.overflow + style.overflowX + style.overflowY);
}

function getScrollParent(node: Element | null): Element {
  let current = node;
  while (current && current !== document.documentElement && !isScrollable(current)) {
    current = current.parentElement;
  }
  return current ?? document.scrollingElement ?? document.documentElement;
}

// Mobile Safari scrolls the page even with overflow: hidden, so additionally prevent touchmove
// outside nested scrollable regions and stop overscroll from chaining to the window.
function preventScrollMobileWebKit() {
  const restoreOverflow = setStyle(document.documentElement, 'overflow', 'hidden');
  let scrollable: Element | undefined;
  let allowTouchMove = false;

  const onTouchStart = (event: TouchEvent) => {
    const target = event.target as Element;
    scrollable = isScrollable(target) ? target : getScrollParent(target);
    allowTouchMove = false;

    // Allow adjusting a text selection or a range input.
    const selection = target.ownerDocument.defaultView?.getSelection();
    if (selection && !selection.isCollapsed && selection.containsNode(target, true)) {
      allowTouchMove = true;
    }
    if (
      event
        .composedPath()
        .some((element) => element instanceof HTMLInputElement && element.type === 'range')
    ) {
      allowTouchMove = true;
    }
  };

  const style = document.createElement('style');
  style.textContent = '@layer {\n  * {\n    overscroll-behavior: contain;\n  }\n}';
  document.head.prepend(style);

  const onTouchMove = (event: TouchEvent) => {
    // Allow pinch-zooming.
    if (event.touches.length === 2 || allowTouchMove) return;
    if (!scrollable || scrollable === document.documentElement || scrollable === document.body) {
      event.preventDefault();
      return;
    }
    // overscroll-behavior does not prevent scroll chaining when the element does not overflow.
    if (
      scrollable.scrollHeight === scrollable.clientHeight &&
      scrollable.scrollWidth === scrollable.clientWidth
    ) {
      event.preventDefault();
    }
  };

  const listenerOptions = { passive: false, capture: true };
  document.addEventListener('touchstart', onTouchStart, listenerOptions);
  document.addEventListener('touchmove', onTouchMove, listenerOptions);

  return () => {
    restoreOverflow();
    document.removeEventListener('touchstart', onTouchStart, listenerOptions);
    document.removeEventListener('touchmove', onTouchMove, listenerOptions);
    style.remove();
  };
}
