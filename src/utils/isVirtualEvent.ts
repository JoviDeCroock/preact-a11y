/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { isAndroid } from './platform';

// Keyboards, assistive technologies, and element.click() all generate a click event with no
// pointer behind it. Screen readers in particular dispatch clicks with detail 0.
// https://github.com/facebook/react/blob/3c713d5/packages/react-dom/src/events/DOMEventProperties.js
export function isVirtualClick(event: MouseEvent | PointerEvent): boolean {
  // JAWS/NVDA with Firefox.
  if ((event as PointerEvent).pointerType === '' && event.isTrusted) return true;

  // Android TalkBack's detail value varies depending on the event listener providing the event,
  // so we have better detection elsewhere.
  if (isAndroid() && (event as PointerEvent).pointerType) {
    return event.type === 'click' && event.buttons === 1;
  }

  return event.detail === 0 && !(event as PointerEvent).pointerType;
}

export function isVirtualPointerEvent(event: PointerEvent): boolean {
  // If the pointer size is zero, then we assume it's from a screen reader.
  // Android TalkBack double tap will sometimes return an event with width and height of 1
  // and pointerType === 'mouse', so we need additional checks.
  // Cannot use "event.pressure === 0" as the sole check due to Safari pointer events always
  // returning pressure === 0 instead of .5.
  return (
    (!isAndroid() && event.width === 0 && event.height === 0) ||
    (event.width === 1 &&
      event.height === 1 &&
      event.pressure === 0 &&
      event.detail === 0 &&
      event.pointerType === 'mouse' &&
      isAndroid())
  );
}
