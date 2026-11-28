/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { getInteractionModality } from '../interactions/useFocusVisible';

/**
 * Internal focus helpers shared by FocusScope, overlays, tooltips and toasts. Adapted from
 * React Aria's `isFocusable`, `isElementVisible`, `focusSafely` and `useFocusVisible` utilities.
 */

const focusableElements = [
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
];

const FOCUSABLE_ELEMENT_SELECTOR =
  focusableElements.join(':not([hidden]),') + ',[tabindex]:not([disabled]):not([hidden])';

const TABBABLE_ELEMENT_SELECTOR = [
  ...focusableElements,
  '[tabindex]:not([tabindex="-1"]):not([disabled])',
].join(':not([hidden]):not([tabindex="-1"]),');

function isStyleVisible(element: Element) {
  const view = element.ownerDocument.defaultView;
  if (!view || !(element instanceof view.HTMLElement || element instanceof view.SVGElement)) {
    return false;
  }
  const { display, visibility } = element.style;
  let visible = display !== 'none' && visibility !== 'hidden' && visibility !== 'collapse';
  if (visible) {
    const computed = view.getComputedStyle(element);
    visible =
      computed.display !== 'none' &&
      computed.visibility !== 'hidden' &&
      computed.visibility !== 'collapse';
  }
  return visible;
}

function isAttributeVisible(element: Element, childElement?: Element) {
  return (
    !element.hasAttribute('hidden') &&
    !element.hasAttribute('data-react-aria-prevent-focus') &&
    !element.hasAttribute('data-preact-a11y-prevent-focus') &&
    (element.nodeName === 'DETAILS' && childElement && childElement.nodeName !== 'SUMMARY'
      ? element.hasAttribute('open')
      : true)
  );
}

/** Whether an element and all of its ancestors are rendered and visible. */
export function isElementVisible(element: Element, childElement?: Element): boolean {
  const parent = element.parentElement;
  return (
    element.nodeName !== '#comment' &&
    isStyleVisible(element) &&
    isAttributeVisible(element, childElement) &&
    (!parent || isElementVisible(parent, element))
  );
}

function isInert(element: Element): boolean {
  for (let node: Element | null = element; node; node = node.parentElement) {
    if ((node as HTMLElement).inert || node.hasAttribute('inert')) return true;
  }
  return false;
}

/** Whether an element can receive focus (including programmatically). */
export function isFocusable(element: Element, options?: { skipVisibilityCheck?: boolean }) {
  return (
    element.matches(FOCUSABLE_ELEMENT_SELECTOR) &&
    !isInert(element) &&
    (options?.skipVisibilityCheck || isElementVisible(element))
  );
}

/** Whether an element is reachable with the Tab key. */
export function isTabbable(element: Element) {
  return (
    element.matches(TABBABLE_ELEMENT_SELECTOR) && isElementVisible(element) && !isInert(element)
  );
}

function cssEscape(value: string) {
  return typeof CSS !== 'undefined' && CSS.escape
    ? CSS.escape(value)
    : value.replace(/["\\]/g, '\\$&');
}

function getRadiosInGroup(element: HTMLInputElement): HTMLInputElement[] {
  if (!element.form) {
    return Array.from(
      element.ownerDocument.querySelectorAll<HTMLInputElement>(
        `input[type="radio"][name="${cssEscape(element.name)}"]`,
      ),
    ).filter((radio) => !radio.form);
  }
  const list = element.form.elements.namedItem(element.name);
  const view = element.ownerDocument.defaultView!;
  if (list instanceof view.RadioNodeList) {
    return Array.from(list).filter(
      (item): item is HTMLInputElement => item instanceof view.HTMLInputElement,
    );
  }
  if (list instanceof view.HTMLInputElement) return [list];
  return [];
}

function isTabbableRadio(element: HTMLInputElement) {
  if (element.checked) return true;
  const radios = getRadiosInGroup(element);
  return radios.length > 0 && !radios.some((radio) => radio.checked);
}

export interface FocusableWalkerOptions {
  from?: Element;
  tabbable?: boolean;
  accept?: (node: Element) => boolean;
}

/** Whether `element` is inside any of the root nodes of a scope. */
export function isElementInScope(element?: Element | null, scope?: Element[] | null): boolean {
  if (!element || !scope) return false;
  return scope.some((node) => node.contains(element));
}

/**
 * Creates a TreeWalker that matches all focusable or tabbable elements below `root`, optionally
 * limited to the nodes of a scope.
 */
export function getFocusableTreeWalker(
  root: Element,
  opts?: FocusableWalkerOptions,
  scope?: Element[],
): TreeWalker {
  const filter = opts?.tabbable ? isTabbable : isFocusable;
  const doc = root?.ownerDocument ?? document;
  const walker = doc.createTreeWalker(root || doc, NodeFilter.SHOW_ELEMENT, {
    acceptNode(node) {
      const element = node as Element;
      if (opts?.from?.contains(element)) return NodeFilter.FILTER_REJECT;

      if (
        opts?.tabbable &&
        element.tagName === 'INPUT' &&
        element.getAttribute('type') === 'radio'
      ) {
        if (!isTabbableRadio(element as HTMLInputElement)) return NodeFilter.FILTER_REJECT;
        const current = walker.currentNode as HTMLInputElement;
        if (
          current.tagName === 'INPUT' &&
          current.type === 'radio' &&
          current.name === (element as HTMLInputElement).name
        ) {
          return NodeFilter.FILTER_REJECT;
        }
      }

      if (
        filter(element) &&
        (!scope || isElementInScope(element, scope)) &&
        (!opts?.accept || opts.accept(element))
      ) {
        return NodeFilter.FILTER_ACCEPT;
      }
      return NodeFilter.FILTER_SKIP;
    },
  });
  if (opts?.from) walker.currentNode = opts.from;
  return walker;
}

/** Returns the last matching node of a walker. */
export function lastNode(walker: TreeWalker): HTMLElement | undefined {
  let next: HTMLElement | undefined;
  let last: HTMLElement | null;
  do {
    last = walker.lastChild() as HTMLElement | null;
    if (last) next = last;
  } while (last);
  return next;
}

/** Focuses an element without scrolling the page. */
export function focusWithoutScrolling(element: HTMLElement | SVGElement | null | undefined) {
  if (!element) return;
  try {
    element.focus({ preventScroll: true });
  } catch {
    // ignore
  }
}

/** Focuses an element, skipping detached nodes. */
export function focusSafely(element: HTMLElement | SVGElement | null | undefined) {
  if (!element?.isConnected) return;
  focusWithoutScrolling(element);
}

// --- Interaction modality and platform ------------------------------------------------------
// Overlays share the single global modality tracker from `interactions/useFocusVisible` so focus
// rings, tooltips, toasts, and focus restoration always agree on how the user is interacting.

export {
  getInteractionModality,
  isFocusVisible,
  resetInteractionModality,
  type Modality,
} from '../interactions/useFocusVisible';
export { isIOS, isWebKit } from '../utils/platform';

/** Ensures the global modality listeners are installed. */
export function setupModalityListeners() {
  getInteractionModality();
}
