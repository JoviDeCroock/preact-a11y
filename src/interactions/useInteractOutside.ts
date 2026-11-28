/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

// Portions of the code in this file are based on code from react.
// Original licensing for the following can be found in the
// NOTICE file in the root directory of this source tree.
// See https://github.com/facebook/react/tree/cc7c1aece46a6b69b41958d731e0fd27c94bfc6c/packages/react-interactions

import { useEffect, useRef } from 'preact/hooks';
import type { RefObject } from '../preactTypes';
import { getEventTarget, getOwnerDocument, nodeContains } from '../utils/domHelpers';
import { useEffectEvent } from '../utils/useEffectEvent';

export interface InteractOutsideProps {
  ref: RefObject<Element>;
  /** Handler called when a pointer interaction that started outside the element completes. */
  onInteractOutside?: (event: PointerEvent) => void;
  /** Handler called when a pointer interaction starts outside the element. */
  onInteractOutsideStart?: (event: PointerEvent) => void;
  /** Whether the interact outside events should be disabled. */
  isDisabled?: boolean;
}

const TOP_LAYER_SELECTOR = '[data-react-aria-top-layer], [data-preact-a11y-top-layer]';

/**
 * Handles interaction outside a given element. Used in components like Dialogs and Popovers so
 * they can close when a user clicks outside them. An interaction counts when it both starts and
 * ends (with a click) outside the element.
 */
export function useInteractOutside(props: InteractOutsideProps): void {
  const { ref, isDisabled } = props;
  const stateRef = useRef({ isPointerDown: false });

  const onPointerDown = useEffectEvent((event: PointerEvent) => {
    if (props.onInteractOutside && isValidEvent(event, ref)) {
      props.onInteractOutsideStart?.(event);
      stateRef.current.isPointerDown = true;
    }
  });

  const triggerInteractOutside = useEffectEvent((event: PointerEvent) => {
    props.onInteractOutside?.(event);
  });

  useEffect(() => {
    const state = stateRef.current;
    if (isDisabled) return;

    const documentObject = getOwnerDocument(ref.current);
    // Use click instead of pointerup to avoid Android Chrome issue
    // https://issues.chromium.org/issues/40732224
    const onClick = (event: MouseEvent) => {
      if (state.isPointerDown && isValidEvent(event, ref)) {
        triggerInteractOutside(event as PointerEvent);
      }
      state.isPointerDown = false;
    };

    documentObject.addEventListener('pointerdown', onPointerDown, true);
    documentObject.addEventListener('click', onClick, true);
    return () => {
      documentObject.removeEventListener('pointerdown', onPointerDown, true);
      documentObject.removeEventListener('click', onClick, true);
    };
  }, [ref, isDisabled, onPointerDown, triggerInteractOutside]);
}

function isValidEvent(event: MouseEvent, ref: RefObject<Element>) {
  if (event.button > 0) return false;
  const target = getEventTarget(event);
  if (target) {
    // If the event target is no longer in the document, ignore the event.
    const ownerDocument = target.ownerDocument;
    if (!ownerDocument || !nodeContains(ownerDocument.documentElement, target)) return false;
    // Elements in the top layer (e.g. toasts) are not considered outside.
    if (target.closest?.(TOP_LAYER_SELECTOR)) return false;
  }
  if (!ref.current) return false;
  // When the event source is inside a Shadow DOM, event.target is just the shadow root.
  // Using event.composedPath instead means we can get the actual element inside the shadow root.
  // This only works if the shadow root is open, there is no way to detect if it is closed.
  return !event.composedPath().includes(ref.current);
}
