/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { useLayoutEffect, useState } from 'preact/hooks';
import type { RefObject } from '../preactTypes';

const focusableSelector = [
  'input:not([disabled]):not([type=hidden])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'button:not([disabled])',
  'a[href]',
  'area[href]',
  'summary',
  'iframe',
  'object',
  'embed',
  'audio[controls]',
  'video[controls]',
  '[contenteditable]:not([contenteditable^="false"])',
  '[tabindex]',
].join(',');

function isHiddenWithin(element: Element, root: Element) {
  let node: Element | null = element;
  while (node && node !== root) {
    if (node.hasAttribute('hidden') || node.hasAttribute('inert')) return true;
    if (node instanceof HTMLElement && node.style.display === 'none') return true;
    node = node.parentElement;
  }
  return false;
}

export interface FocusableElementsOptions {
  /** Only include elements reachable with the Tab key. */
  tabbable?: boolean;
  /** Also include the root itself when it is focusable. */
  includeRoot?: boolean;
}

/** Returns focusable descendants of `root` in DOM order, skipping hidden, inert, and disabled. */
export function getFocusableElements(
  root: Element,
  options: FocusableElementsOptions = {},
): HTMLElement[] {
  const candidates = Array.from(root.querySelectorAll<HTMLElement>(focusableSelector));
  if (options.includeRoot && root instanceof HTMLElement && root.matches(focusableSelector))
    candidates.unshift(root);
  return candidates.filter(
    (element) =>
      !isHiddenWithin(element, root) &&
      !(element as HTMLButtonElement).disabled &&
      (!options.tabbable || element.tabIndex >= 0),
  );
}

/**
 * Tracks whether an element has a tabbable descendant. Used by tab panels, which should only be
 * tabbable themselves when their content is not.
 */
export function useHasTabbableChild(
  ref: RefObject<Element>,
  options: { isDisabled?: boolean } = {},
): boolean {
  const [hasTabbableChild, setHasTabbableChild] = useState(false);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || options.isDisabled) return;
    const update = () =>
      setHasTabbableChild(getFocusableElements(element, { tabbable: true }).length > 0);
    update();
    if (typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(update);
    observer.observe(element, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['tabindex', 'disabled', 'hidden', 'inert', 'href', 'contenteditable'],
    });
    return () => observer.disconnect();
  }, [ref, options.isDisabled]);
  return options.isDisabled ? false : hasTabbableChild;
}

/** Whether `event` was a printable character that should feed typeahead. */
export function isTypeaheadKey(event: KeyboardEvent) {
  return event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
}
