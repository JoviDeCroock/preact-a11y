/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

let region: HTMLElement | undefined;

/**
 * Announces a message through a shared, visually hidden assertive live region. The message is
 * cleared after `timeout` milliseconds so it is not re-read when the user navigates the page.
 */
export function announce(message: string, timeout = 7000): void {
  if (typeof document === 'undefined' || !message) return;
  if (!region?.isConnected) {
    region = document.createElement('div');
    region.dataset.preactA11yLiveAnnouncer = '';
    region.setAttribute('aria-live', 'assertive');
    region.setAttribute('aria-atomic', 'true');
    region.setAttribute('role', 'log');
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
