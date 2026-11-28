/*
 * Copyright 2023 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { focusWithoutScrolling } from './focusWithoutScrolling';

export interface LinkModifiers {
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}

interface OpenLink {
  (target: HTMLAnchorElement, modifiers: LinkModifiers, setOpening?: boolean): void;
  /** True while `openLink` dispatches its synthetic click, so it is not treated as user input. */
  isOpening: boolean;
}

/**
 * Activates a link by dispatching a trusted-looking click with the given modifiers, which lets the
 * browser apply its native behavior (navigation, new tab, download).
 */
export const openLink: OpenLink = /* @__PURE__ */ Object.assign(
  (target: HTMLAnchorElement, modifiers: LinkModifiers, setOpening = true) => {
    const { metaKey, ctrlKey, altKey, shiftKey } = modifiers;
    const event = new MouseEvent('click', {
      metaKey,
      ctrlKey,
      altKey,
      shiftKey,
      detail: 1,
      bubbles: true,
      cancelable: true,
    });
    openLink.isOpening = setOpening;
    focusWithoutScrolling(target);
    target.dispatchEvent(event);
    openLink.isOpening = false;
  },
  { isOpening: false },
);
