/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

// Portions of the code in this file are based on code from react.
// Original licensing for the following can be found in the
// NOTICE file in the root directory of this source tree.
// See https://github.com/facebook/react/tree/cc7c1aece46a6b69b41958d731e0fd27c94bfc6c/packages/react-interactions

import { useCallback, useRef, useState } from 'preact/hooks';
import type { FocusEventHandler, JSX, TargetedFocusEvent } from '../preactTypes';
import {
  getActiveElement,
  getEventTarget,
  getOwnerDocument,
  nodeContains,
} from '../utils/domHelpers';
import { useGlobalListeners } from '../utils/useGlobalListeners';
import { useSyntheticBlurEvent } from './useSyntheticBlurEvent';

export interface FocusWithinProps {
  /** Whether the focus within events should be disabled. */
  isDisabled?: boolean;
  /** Handler that is called when the target element or a descendant receives focus. */
  onFocusWithin?: FocusEventHandler<HTMLElement>;
  /** Handler that is called when the target element and all descendants lose focus. */
  onBlurWithin?: FocusEventHandler<HTMLElement>;
  /** Handler that is called when the the focus within state changes. */
  onFocusWithinChange?: (isFocusWithin: boolean) => void;
}

export interface FocusWithinResult {
  /** Props to spread onto the target element. */
  focusWithinProps: Pick<JSX.HTMLAttributes<HTMLElement>, 'onfocusin' | 'onfocusout'>;
  /** Whether focus is within the element. Preact A11y extension. */
  isFocusWithin: boolean;
}

/** Handles focus events for the target and its descendants. */
export function useFocusWithin(props: FocusWithinProps = {}): FocusWithinResult {
  const [isFocusWithin, setFocusWithin] = useState(false);
  const state = useRef({ isFocusWithin: false });
  const propsRef = useRef(props);
  propsRef.current = props;
  const { addGlobalListener, removeAllGlobalListeners } = useGlobalListeners();

  const onBlur = useCallback(
    (event: TargetedFocusEvent<Element>) => {
      // Ignore events bubbling through portals.
      if (!nodeContains(event.currentTarget, getEventTarget(event))) return;

      // We don't want to trigger onBlurWithin and then immediately onFocusWithin again
      // when moving focus inside the element. Only trigger if the currentTarget doesn't
      // include the relatedTarget (where focus is moving).
      if (
        state.current.isFocusWithin &&
        !nodeContains(event.currentTarget, event.relatedTarget as Element | null)
      ) {
        state.current.isFocusWithin = false;
        removeAllGlobalListeners();
        setFocusWithin(false);
        propsRef.current.onBlurWithin?.(event as unknown as TargetedFocusEvent<HTMLElement>);
        propsRef.current.onFocusWithinChange?.(false);
      }
    },
    [removeAllGlobalListeners],
  );

  const onSyntheticFocus = useSyntheticBlurEvent(onBlur);

  const onFocus = useCallback(
    (event: TargetedFocusEvent<Element>) => {
      // Ignore events bubbling through portals.
      if (!nodeContains(event.currentTarget, getEventTarget(event))) return;

      // Double check that document.activeElement actually matches event.target in case a
      // previously chained focus handler already moved focus somewhere else.
      const target = getEventTarget(event);
      const ownerDocument = getOwnerDocument(target);
      const activeElement = getActiveElement(ownerDocument);
      if (!state.current.isFocusWithin && activeElement === target) {
        propsRef.current.onFocusWithin?.(event as unknown as TargetedFocusEvent<HTMLElement>);
        propsRef.current.onFocusWithinChange?.(true);
        state.current.isFocusWithin = true;
        setFocusWithin(true);
        onSyntheticFocus(event as unknown as FocusEvent);

        // Browsers don't fire blur events when elements are removed from the DOM.
        // However, if a focus event occurs outside the element we're tracking, we
        // can manually fire onBlur.
        const currentTarget = event.currentTarget;
        addGlobalListener(
          ownerDocument,
          'focus',
          (focusEvent: FocusEvent) => {
            const focusTarget = getEventTarget(focusEvent);
            if (state.current.isFocusWithin && !nodeContains(currentTarget, focusTarget)) {
              const blur = new (ownerDocument.defaultView ?? window).FocusEvent('blur', {
                relatedTarget: focusTarget,
              });
              Object.defineProperty(blur, 'target', { value: currentTarget });
              Object.defineProperty(blur, 'currentTarget', { value: currentTarget });
              onBlur(blur as unknown as TargetedFocusEvent<Element>);
            }
          },
          { capture: true },
        );
      }
    },
    [addGlobalListener, onBlur, onSyntheticFocus],
  );

  if (props.isDisabled) {
    return { focusWithinProps: {}, isFocusWithin: false };
  }

  return {
    isFocusWithin,
    focusWithinProps: {
      onfocusin: onFocus as FocusEventHandler<HTMLElement>,
      onfocusout: onBlur as FocusEventHandler<HTMLElement>,
    },
  };
}
