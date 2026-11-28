/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { FOCUSABLE_ELEMENT_SELECTOR } from './focusableSelectors';

function isInert(element: Element): boolean {
  for (let node: Element | null = element; node; node = node.parentElement) {
    if ((node as HTMLElement).inert) return true;
  }
  return false;
}

/** Whether the element can receive focus (visibility is not checked). */
export function isFocusable(element: Element): boolean {
  return element.matches(FOCUSABLE_ELEMENT_SELECTOR) && !isInert(element);
}
