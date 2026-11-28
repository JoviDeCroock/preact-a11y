/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject } from '../preactTypes';
import { useFocusable, type FocusableOptions } from '../interactions/useFocusable';
import { usePress } from '../interactions/usePress';
import type { PressEvents } from '../types';
import { filterDOMProps } from '../utils/filterDOMProps';
import { mergeProps } from '../utils/mergeProps';

type Booleanish = boolean | 'true' | 'false';

export interface AriaButtonProps extends PressEvents, FocusableOptions {
  /** Whether the button is disabled. */
  isDisabled?: boolean;
  /** The HTML element used to render the button, e.g. 'a' or 'span'. @default 'button' */
  elementType?: keyof JSX.IntrinsicElements;
  /** The behavior of the button when used in an HTML form. @default 'button' */
  type?: 'button' | 'submit' | 'reset';
  /** Whether to prevent focus from moving to the button when pressing it. */
  preventFocusOnPress?: boolean;
  /** Whether the button can stay focusable (removed from the tab order) while disabled. */
  allowFocusWhenDisabled?: boolean;
  /** Overrides the tab index while enabled. Preact A11y extension. */
  tabIndex?: number;
  /** A URL to link to if elementType="a". */
  href?: string;
  /** The target window for the link if elementType="a". */
  target?: string;
  /** The relationship between the linked resource and the current page if elementType="a". */
  rel?: string;
  /** The `<form>` element to associate the button with. */
  form?: string;
  /** The URL that processes the information submitted by the button. */
  formAction?: string;
  /** How the form data is encoded when submitted by this button. */
  formEncType?: string;
  /** The HTTP method used to submit the form. */
  formMethod?: string;
  /** Whether the form should skip validation when submitted by this button. */
  formNoValidate?: boolean;
  /** Where to display the response after submitting the form. */
  formTarget?: string;
  /** Submitted as a pair with the button's value as part of the form data. */
  name?: string;
  /** The value associated with the button's name when it's submitted with the form data. */
  value?: string;
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-details'?: string;
  'aria-disabled'?: Booleanish;
  'aria-expanded'?: Booleanish;
  'aria-haspopup'?: Booleanish | 'menu' | 'listbox' | 'tree' | 'grid' | 'dialog';
  'aria-controls'?: string;
  'aria-pressed'?: Booleanish | 'mixed';
  'aria-current'?: Booleanish | 'page' | 'step' | 'location' | 'date' | 'time';
  [dataAttribute: `data-${string}`]: unknown;
}

export type AriaButtonOptions = AriaButtonProps;

export interface ButtonAria {
  /** Props for the button element. */
  buttonProps: JSX.ButtonHTMLAttributes<HTMLButtonElement>;
  /** Whether the button is currently pressed. */
  isPressed: boolean;
}

/**
 * Provides the behavior and accessibility implementation for a button component. Handles mouse,
 * keyboard, and touch interactions, focus behavior, and ARIA props for both native button
 * elements and custom element types.
 */
export function useButton(props: AriaButtonProps = {}, ref?: RefObject<Element>): ButtonAria {
  const {
    elementType = 'button',
    isDisabled,
    onPress,
    onPressStart,
    onPressEnd,
    onPressUp,
    onPressChange,
    preventFocusOnPress,
    allowFocusWhenDisabled,
    onClick,
    href,
    target,
    rel,
    type = 'button',
  } = props;

  let additionalProps: Record<string, unknown>;
  if (elementType === 'button') {
    additionalProps = {
      type,
      disabled: isDisabled,
      form: props.form,
      formAction: props.formAction,
      formEncType: props.formEncType,
      formMethod: props.formMethod,
      formNoValidate: props.formNoValidate,
      formTarget: props.formTarget,
      name: props.name,
      value: props.value,
    };
  } else {
    additionalProps = {
      role: 'button',
      href: elementType === 'a' && !isDisabled ? href : undefined,
      target: elementType === 'a' ? target : undefined,
      type: elementType === 'input' ? type : undefined,
      disabled: elementType === 'input' ? isDisabled : undefined,
      'aria-disabled': !isDisabled || elementType === 'input' ? undefined : isDisabled,
      rel: elementType === 'a' ? rel : undefined,
    };
  }

  const { pressProps, isPressed } = usePress({
    onPressStart,
    onPressEnd,
    onPressChange,
    onPress,
    onPressUp,
    onClick,
    isDisabled,
    preventFocusOnPress,
    ref,
  });

  const { focusableProps } = useFocusable(props, ref);
  if (allowFocusWhenDisabled) {
    focusableProps.tabIndex = isDisabled ? -1 : focusableProps.tabIndex;
  }
  if (props.tabIndex !== undefined && !isDisabled) {
    focusableProps.tabIndex = props.tabIndex;
  }
  const buttonProps = mergeProps<Record<string, unknown>>(
    focusableProps as Record<string, unknown>,
    pressProps as Record<string, unknown>,
    filterDOMProps(props, { labelable: true }),
  );

  return {
    isPressed,
    buttonProps: mergeProps<Record<string, unknown>>(additionalProps, buttonProps, {
      'aria-haspopup': props['aria-haspopup'],
      'aria-expanded': props['aria-expanded'],
      'aria-controls': props['aria-controls'],
      'aria-pressed': props['aria-pressed'],
      'aria-current': props['aria-current'],
      'aria-disabled': props['aria-disabled'],
    }) as JSX.ButtonHTMLAttributes<HTMLButtonElement>,
  };
}
