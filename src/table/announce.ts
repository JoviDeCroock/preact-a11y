/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

const LIVE_REGION_ATTRIBUTE = 'data-preact-a11y-table-announcer';

/** Announces `message` through a shared, visually hidden polite live region. */
export function announceTableMessage(message: string, timeout = 7000) {
  if (typeof document === 'undefined' || !message) return;
  let region = document.querySelector<HTMLElement>(`[${LIVE_REGION_ATTRIBUTE}]`);
  if (!region) {
    region = document.createElement('div');
    region.setAttribute(LIVE_REGION_ATTRIBUTE, '');
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('aria-relevant', 'additions');
    Object.assign(region.style, {
      border: '0',
      clip: 'rect(0 0 0 0)',
      clipPath: 'inset(50%)',
      height: '1px',
      margin: '-1px',
      overflow: 'hidden',
      padding: '0',
      position: 'absolute',
      width: '1px',
      whiteSpace: 'nowrap',
    });
    document.body.append(region);
  }
  const node = document.createElement('div');
  node.textContent = message;
  region.append(node);
  setTimeout(() => node.remove(), timeout);
}
