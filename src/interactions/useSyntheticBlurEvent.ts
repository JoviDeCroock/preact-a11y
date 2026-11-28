/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { useCallback, useEffect, useRef } from 'preact/hooks';
import type { TargetedFocusEvent } from '../preactTypes';
import { getActiveElement, getEventTarget } from '../utils/domHelpers';

type FocusHandler = (event: TargetedFocusEvent<Element>) => void;

type DisableableElement =
  | HTMLButtonElement
  | HTMLInputElement
  | HTMLTextAreaElement
  | HTMLSelectElement;

/**
 * Browsers do not fire `blur` when a focused element becomes disabled. Returns a focus handler
 * that watches the focused form control and dispatches a synthetic blur/focusout pair when its
 * `disabled` attribute is set, so focus state never gets stuck.
 */
export function useSyntheticBlurEvent(_onBlur?: FocusHandler): (event: FocusEvent) => void {
  const stateRef = useRef({ isFocused: false, observer: null as MutationObserver | null });

  useEffect(() => {
    const state = stateRef.current;
    return () => {
      state.observer?.disconnect();
      state.observer = null;
    };
  }, []);

  return useCallback((event: FocusEvent) => {
    const target = getEventTarget(event);
    if (
      !(
        target instanceof HTMLButtonElement ||
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      )
    ) {
      return;
    }
    const state = stateRef.current;
    state.isFocused = true;
    const element: DisableableElement = target;

    // Preact listens to native blur/focusout events directly, so the synthetic events
    // dispatched below reach the element's handlers without calling them manually.
    const onBlurHandler = () => {
      state.isFocused = false;
      state.observer?.disconnect();
      state.observer = null;
    };
    element.addEventListener('focusout', onBlurHandler, { once: true });

    state.observer?.disconnect();
    state.observer = new MutationObserver(() => {
      if (state.isFocused && element.disabled) {
        state.observer?.disconnect();
        const active = getActiveElement(element.ownerDocument);
        const relatedTarget = element === active ? null : active;
        element.dispatchEvent(new FocusEvent('blur', { relatedTarget }));
        element.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget }));
      }
    });
    state.observer.observe(element, { attributes: true, attributeFilter: ['disabled'] });
  }, []);
}
