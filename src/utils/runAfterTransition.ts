/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { requestFrame } from './animationFrame';

const transitionsByElement = new Map<EventTarget, Set<string>>();
const transitionCallbacks = new Set<() => void>();
let listening = false;

function onTransitionStart(event: Event) {
  if (!('propertyName' in event) || !event.target) return;
  let transitions = transitionsByElement.get(event.target);
  if (!transitions) {
    transitions = new Set();
    transitionsByElement.set(event.target, transitions);
    event.target.addEventListener('transitioncancel', onTransitionEnd);
  }
  transitions.add((event as TransitionEvent).propertyName);
}

function onTransitionEnd(event: Event) {
  if (!('propertyName' in event) || !event.target) return;
  const properties = transitionsByElement.get(event.target);
  if (!properties) return;
  properties.delete((event as TransitionEvent).propertyName);
  if (properties.size === 0) {
    event.target.removeEventListener('transitioncancel', onTransitionEnd);
    transitionsByElement.delete(event.target);
  }
  if (transitionsByElement.size === 0) {
    for (const callback of transitionCallbacks) callback();
    transitionCallbacks.clear();
  }
}

/** Starts tracking running CSS transitions. Called lazily so importing the package has no side effects. */
export function setupTransitionTracking(): void {
  if (listening || typeof document === 'undefined') return;
  listening = true;
  document.addEventListener('transitionrun', onTransitionStart);
  document.addEventListener('transitionend', onTransitionEnd);
}

/** Runs `fn` once every running CSS transition in the document has finished. */
export function runAfterTransition(fn: () => void): void {
  setupTransitionTracking();
  requestFrame(() => {
    for (const [target] of transitionsByElement) {
      if ('isConnected' in target && !(target as Node).isConnected) {
        transitionsByElement.delete(target);
      }
    }
    if (transitionsByElement.size === 0) fn();
    else transitionCallbacks.add(fn);
  });
}
