/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { useState } from 'preact/hooks';
import type { JSX, RefObject } from '../preactTypes';
import type { PressEvent } from '../types';
import { useButton, type AriaButtonProps } from './useButton';

export interface AriaToggleButtonProps extends AriaButtonProps {
  /** Whether the element should be selected (controlled). */
  isSelected?: boolean;
  /** Whether the element should be selected (uncontrolled). */
  defaultSelected?: boolean;
  /** Handler that is called when the element's selection state changes. */
  onChange?: (isSelected: boolean) => void;
}

export type AriaToggleButtonOptions = AriaToggleButtonProps;

/** A toggle state object, as created by `useToggleState` in React Stately. */
export interface ToggleState {
  readonly isSelected: boolean;
  readonly defaultSelected?: boolean;
  setSelected(isSelected: boolean): void;
  toggle(): void;
}

export interface ToggleButtonResult {
  /** Props for the button element. */
  buttonProps: JSX.ButtonHTMLAttributes<HTMLButtonElement>;
  /** Whether the button is currently pressed. */
  isPressed: boolean;
  /** Whether the button is selected. */
  isSelected: boolean;
  /** Whether the button is disabled. */
  isDisabled: boolean;
}

export type ToggleButtonAria = ToggleButtonResult;

function isToggleState(value: unknown): value is ToggleState {
  return value != null && typeof (value as ToggleState).toggle === 'function';
}

/**
 * Provides the behavior and accessibility implementation for a toggle button component.
 * ToggleButtons allow users to toggle a selection on or off, for example switching between two
 * states or modes.
 *
 * Selection state is managed internally from `isSelected`/`defaultSelected`/`onChange`, or by a
 * React Stately compatible `ToggleState` passed as the second argument.
 */
export function useToggleButton(
  props: AriaToggleButtonProps,
  state: ToggleState,
  ref?: RefObject<Element>,
): ToggleButtonResult;
export function useToggleButton(
  props?: AriaToggleButtonProps,
  ref?: RefObject<Element>,
): ToggleButtonResult;
export function useToggleButton(
  props: AriaToggleButtonProps = {},
  stateOrRef?: ToggleState | RefObject<Element>,
  maybeRef?: RefObject<Element>,
): ToggleButtonResult {
  const externalState = isToggleState(stateOrRef) ? stateOrRef : undefined;
  const ref = externalState ? maybeRef : (stateOrRef as RefObject<Element> | undefined);
  const [uncontrolled, setUncontrolled] = useState(props.defaultSelected ?? false);
  const isSelected = externalState ? externalState.isSelected : (props.isSelected ?? uncontrolled);

  const result = useButton(
    {
      ...props,
      onPress(event: PressEvent) {
        if (externalState) {
          externalState.toggle();
        } else {
          const next = !isSelected;
          if (props.isSelected === undefined) setUncontrolled(next);
          props.onChange?.(next);
        }
        props.onPress?.(event);
      },
    },
    ref,
  );

  return {
    isPressed: result.isPressed,
    isSelected,
    isDisabled: props.isDisabled || false,
    buttonProps: {
      ...result.buttonProps,
      'aria-pressed': isSelected,
    },
  };
}
