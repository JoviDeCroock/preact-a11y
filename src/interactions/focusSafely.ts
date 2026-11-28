/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { getActiveElement, getOwnerDocument } from '../utils/domHelpers';
import { focusWithoutScrolling } from '../utils/focusWithoutScrolling';
import { runAfterTransition } from '../utils/runAfterTransition';
import { getInteractionModality } from './useFocusVisible';

/**
 * Focuses the element without scrolling. With a virtual modality (screen readers), focus is
 * deferred until running transitions finish, because moving focus mid-animation can make the
 * screen reader lose its place.
 */
export function focusSafely(element: HTMLElement | SVGElement): void {
  if (!element.isConnected) return;
  const ownerDocument = getOwnerDocument(element);
  if (getInteractionModality() === 'virtual') {
    const lastFocusedElement = getActiveElement(ownerDocument);
    runAfterTransition(() => {
      const activeElement = getActiveElement(ownerDocument);
      // Only restore focus if we've lost focus to the body, the alternative is that focus has been
      // purposefully moved elsewhere.
      if (
        (activeElement === lastFocusedElement || activeElement === ownerDocument.body) &&
        element.isConnected
      ) {
        focusWithoutScrolling(element);
      }
    });
  } else {
    focusWithoutScrolling(element);
  }
}
