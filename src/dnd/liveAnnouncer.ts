/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

export type Assertiveness = 'assertive' | 'polite';

const LIVE_REGION_TIMEOUT = 7000;

let root: HTMLElement | null = null;
let assertiveLog: HTMLElement | null = null;
let politeLog: HTMLElement | null = null;

function createLog(assertiveness: Assertiveness) {
  const log = document.createElement('div');
  log.setAttribute('role', 'log');
  log.setAttribute('aria-live', assertiveness);
  log.setAttribute('aria-relevant', 'additions');
  return log;
}

function ensureAnnouncer(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  if (root?.isConnected) return root;
  root = document.createElement('div');
  root.dataset.liveAnnouncer = 'true';
  Object.assign(root.style, {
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
  assertiveLog = createLog('assertive');
  politeLog = createLog('polite');
  root.append(assertiveLog, politeLog);
  document.body.prepend(root);
  return root;
}

/** Returns the announcer root so modal interactions can keep it exposed while hiding the page. */
export function getAnnouncerElement(): HTMLElement | null {
  return ensureAnnouncer();
}

/** Announces a message through a shared visually hidden live region. */
export function announce(
  message: string,
  assertiveness: Assertiveness = 'assertive',
  timeout = LIVE_REGION_TIMEOUT,
): void {
  if (!ensureAnnouncer()) return;
  const node = document.createElement('div');
  node.textContent = message;
  (assertiveness === 'assertive' ? assertiveLog : politeLog)?.append(node);
  if (message !== '') setTimeout(() => node.remove(), timeout);
}

/** Removes queued announcements. */
export function clearAnnouncer(assertiveness?: Assertiveness): void {
  if (!assertiveness || assertiveness === 'assertive') assertiveLog?.replaceChildren();
  if (!assertiveness || assertiveness === 'polite') politeLog?.replaceChildren();
}

/** Removes the shared announcer from the document. */
export function destroyAnnouncer(): void {
  root?.remove();
  root = assertiveLog = politeLog = null;
}
