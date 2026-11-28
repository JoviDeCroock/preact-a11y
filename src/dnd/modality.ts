/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { useEffect, useState } from 'preact/hooks';

export type DragModality = 'keyboard' | 'touch' | 'virtual';
type RawModality = 'keyboard' | 'pointer' | 'virtual' | null;

let rawModality: RawModality = null;
let installed = false;
// Enter/Space on buttons dispatch a detail-0 click; it belongs to the keyboard, not a screen reader.
let keyboardActivation = false;
const listeners = new Set<() => void>();

function setRawModality(value: RawModality) {
  if (rawModality === value) return;
  rawModality = value;
  for (const listener of listeners) listener();
}

/** Detects pointer events synthesized by assistive technology (zero-sized or pressure-less). */
export function isVirtualPointerEvent(event: PointerEvent | MouseEvent): boolean {
  const pointer = event as PointerEvent;
  if (pointer.width === 0 && pointer.height === 0) return true;
  return (
    pointer.width === 1 &&
    pointer.height === 1 &&
    pointer.pressure === 0 &&
    event.detail === 0 &&
    pointer.pointerType === 'mouse'
  );
}

/** Detects keyboard- or screen-reader-dispatched clicks, which carry no click count. */
export function isVirtualClick(event: MouseEvent | PointerEvent): boolean {
  const pointerType = (event as PointerEvent).pointerType;
  if (pointerType === '' && event.isTrusted) return true;
  // jsdom stringifies a missing pointerType to "undefined" for synthesized keyboard clicks.
  return event.detail === 0 && (!pointerType || pointerType === 'undefined');
}

function install() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.metaKey || event.ctrlKey || event.key === 'Meta' || event.key === 'Control') {
        return;
      }
      keyboardActivation = event.key === 'Enter' || event.key === ' ';
      setRawModality('keyboard');
    },
    true,
  );
  document.addEventListener(
    'keyup',
    () => {
      if (keyboardActivation) setTimeout(() => (keyboardActivation = false), 0);
    },
    true,
  );
  document.addEventListener(
    'pointerdown',
    (event) => {
      keyboardActivation = false;
      setRawModality(isVirtualPointerEvent(event) ? 'virtual' : 'pointer');
    },
    true,
  );
  document.addEventListener(
    'click',
    (event) => {
      if (!isVirtualClick(event)) return;
      if (keyboardActivation && rawModality === 'keyboard') {
        keyboardActivation = false;
        return;
      }
      setRawModality('virtual');
    },
    true,
  );
}

function mapModality(modality: RawModality): DragModality {
  if (modality === 'keyboard') return 'keyboard';
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  ) {
    return 'touch';
  }
  return 'virtual';
}

/** Returns the current drag modality: keyboard, touch, or virtual (screen reader / pointer). */
export function getDragModality(): DragModality {
  install();
  return mapModality(rawModality);
}

/** Forces the modality, used when an interaction is known to be keyboard-driven. */
export function setDragModality(modality: 'keyboard' | 'virtual'): void {
  setRawModality(modality);
}

/** Subscribes to drag modality changes. */
export function useDragModality(): DragModality {
  install();
  const [modality, setModality] = useState(() => mapModality(rawModality));
  useEffect(() => {
    const listener = () => setModality(mapModality(rawModality));
    listeners.add(listener);
    listener();
    return () => {
      listeners.delete(listener);
    };
  }, []);
  return modality;
}
