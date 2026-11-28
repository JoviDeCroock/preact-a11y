/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

export function getOwnerDocument(element: Element | EventTarget | null | undefined): Document {
  return (element as Element | null | undefined)?.ownerDocument ?? document;
}

export function getOwnerWindow(
  element: Element | Window | EventTarget | null | undefined,
): Window & typeof globalThis {
  if (element && 'window' in element && (element as Window).window === element) {
    return element as Window & typeof globalThis;
  }
  const doc = getOwnerDocument(element as Element | null | undefined);
  return (doc.defaultView || window) as Window & typeof globalThis;
}

/** The event's original target, piercing open shadow roots. */
export function getEventTarget<T extends EventTarget = Element>(event: Event): T {
  const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
  return ((path.length > 0 ? path[0] : null) ?? event.target) as T;
}

/** `Node.contains` that tolerates null values and nodes inside open shadow roots. */
export function nodeContains(
  node: Node | EventTarget | null | undefined,
  other: Node | EventTarget | null | undefined,
): boolean {
  if (!node || !other) return false;
  let current: Node | null = other as Node;
  while (current) {
    if (current === node) return true;
    if (typeof (node as Node).contains === 'function' && (node as Node).contains(current)) {
      return true;
    }
    const root = current.getRootNode?.();
    current = root && root !== current && 'host' in root ? (root as ShadowRoot).host : null;
  }
  return false;
}

/** The focused element, descending into open shadow roots. */
export function getActiveElement(doc: Document = document): Element | null {
  let active = doc.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
}
