/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

// Handlers read the latest props through a ref and intentionally reuse the prop names.
/* oxlint-disable no-shadow */

// Portions of the code in this file are based on code from react.
// Original licensing for the following can be found in the
// NOTICE file in the root directory of this source tree.
// See https://github.com/facebook/react/tree/cc7c1aece46a6b69b41958d731e0fd27c94bfc6c/packages/react-interactions

import { useCallback, useRef, useState } from 'preact/hooks';
import type { JSX, TargetedFocusEvent } from '../preactTypes';
import { getActiveElement, getEventTarget, getOwnerDocument } from '../utils/domHelpers';
import { isFocusVisible, useFocusVisibleListener } from './useFocusVisible';
import { useFocusWithin } from './useFocusWithin';
import { useSyntheticBlurEvent } from './useSyntheticBlurEvent';

export {
  addWindowFocusTracking,
  getInteractionModality,
  isFocusVisible,
  setInteractionModality,
  useFocusVisible,
  useFocusVisibleListener,
  useInteractionModality,
  type FocusVisibleHandler,
  type FocusVisibleProps,
  type FocusVisibleResult,
  type Modality,
} from './useFocusVisible';

export interface FocusEvents<Target extends EventTarget = HTMLElement> {
  /** Handler that is called when the element receives focus. */
  onFocus?: (event: TargetedFocusEvent<Target>) => void;
  /** Handler that is called when the element loses focus. */
  onBlur?: (event: TargetedFocusEvent<Target>) => void;
  /** Handler that is called when the element's focus status changes. */
  onFocusChange?: (isFocused: boolean) => void;
}

export interface FocusProps<Target extends EventTarget = HTMLElement> extends FocusEvents<Target> {
  /** Whether the focus events should be disabled. */
  isDisabled?: boolean;
}

export interface FocusResult {
  /** Props to spread onto the target element. */
  focusProps: Pick<JSX.HTMLAttributes<HTMLElement>, 'onBlur' | 'onFocus'>;
  /** Whether the element itself (not a descendant) is focused. Preact A11y extension. */
  isFocused: boolean;
}

/**
 * Handles focus events for the immediate target. Focus events on child elements will be ignored.
 */
export function useFocus<Target extends EventTarget = HTMLElement>(
  props: FocusProps<Target> = {},
): FocusResult {
  const { isDisabled } = props;
  const [isFocused, setFocused] = useState(false);
  const propsRef = useRef(props);
  propsRef.current = props;

  const onBlur = useCallback((event: TargetedFocusEvent<Element>) => {
    // Only handle blur events on the element itself, not its descendants.
    if (getEventTarget(event) !== event.currentTarget) return;
    const { onBlur, onFocusChange } = propsRef.current;
    setFocused(false);
    onBlur?.(event as unknown as TargetedFocusEvent<Target>);
    onFocusChange?.(false);
  }, []);

  const onSyntheticFocus = useSyntheticBlurEvent(onBlur);

  const onFocus = useCallback(
    (event: TargetedFocusEvent<Element>) => {
      // Double check that document.activeElement actually matches event.target in case a
      // previously chained focus handler already moved focus somewhere else.
      const target = getEventTarget(event);
      const activeElement = getActiveElement(getOwnerDocument(target));
      if (target === event.currentTarget && target === activeElement) {
        const { onFocus, onFocusChange } = propsRef.current;
        setFocused(true);
        onFocus?.(event as unknown as TargetedFocusEvent<Target>);
        onFocusChange?.(true);
        onSyntheticFocus(event as unknown as FocusEvent);
      }
    },
    [onSyntheticFocus],
  );

  return {
    focusProps: isDisabled
      ? {}
      : {
          onFocus: onFocus as JSX.HTMLAttributes<HTMLElement>['onFocus'],
          onBlur: onBlur as JSX.HTMLAttributes<HTMLElement>['onBlur'],
        },
    isFocused: !isDisabled && isFocused,
  };
}

export interface FocusRingOptions extends FocusProps {
  /** Whether to show the focus ring when something inside the container element has focus. */
  within?: boolean;
  /** Whether the element is a text input. */
  isTextInput?: boolean;
  /** Whether the element will be auto focused. */
  autoFocus?: boolean;
}

export type AriaFocusRingProps = FocusRingOptions;

export interface FocusRingAria {
  /** Props to apply to the container element with the focus ring. */
  focusProps: Pick<
    JSX.HTMLAttributes<HTMLElement>,
    'onBlur' | 'onFocus' | 'onfocusin' | 'onfocusout'
  >;
  /** Whether the element is currently focused. */
  isFocused: boolean;
  /** Whether keyboard focus should be visible. */
  isFocusVisible: boolean;
}

/**
 * Determines whether a focus ring should be shown to indicate keyboard focus. Focus rings are
 * visible only when the user is interacting with a keyboard, not with a mouse, touch, or other
 * input methods.
 */
export function useFocusRing(props: FocusRingOptions = {}): FocusRingAria {
  const { autoFocus = false, isTextInput, within } = props;
  const state = useRef({ isFocused: false, isFocusVisible: autoFocus || isFocusVisible() });
  const [isFocused, setFocused] = useState(false);
  const [isFocusVisibleState, setFocusVisible] = useState(
    () => state.current.isFocused && state.current.isFocusVisible,
  );
  const propsRef = useRef(props);
  propsRef.current = props;

  const updateState = useCallback(
    () => setFocusVisible(state.current.isFocused && state.current.isFocusVisible),
    [],
  );

  const onFocusChange = useCallback(
    (focused: boolean) => {
      state.current.isFocused = focused;
      state.current.isFocusVisible = isFocusVisible();
      setFocused(focused);
      updateState();
      propsRef.current.onFocusChange?.(focused);
    },
    [updateState],
  );

  useFocusVisibleListener(
    (visible) => {
      state.current.isFocusVisible = visible;
      updateState();
    },
    [isTextInput, isFocused],
    { enabled: isFocused, isTextInput },
  );

  const { focusProps } = useFocus({
    isDisabled: within || props.isDisabled,
    onFocus: props.onFocus,
    onBlur: props.onBlur,
    onFocusChange,
  });

  const { focusWithinProps } = useFocusWithin({
    isDisabled: !within || props.isDisabled,
    onFocusWithin: props.onFocus,
    onBlurWithin: props.onBlur,
    onFocusWithinChange: onFocusChange,
  });

  return {
    isFocused,
    isFocusVisible: isFocusVisibleState,
    focusProps: within ? focusWithinProps : focusProps,
  };
}
