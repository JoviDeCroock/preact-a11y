/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { cloneElement } from 'preact';
import type { VNode } from 'preact';
import type { JSX } from '../preactTypes';
import { mergeProps } from '../utils/mergeProps';
import { useFocusRing } from './useFocus';

export interface FocusRingProps {
  /** A single native Preact element that receives focus handlers and classes. */
  children: VNode<JSX.HTMLAttributes<HTMLElement>>;
  /** Class applied whenever the element, or its descendants with `within`, is focused. */
  focusClass?: string;
  /** Class applied only when keyboard focus should be visibly indicated. */
  focusRingClass?: string;
  /** Whether to show the focus ring when something inside the container element has focus. */
  within?: boolean;
  /** Whether the element is a text input. */
  isTextInput?: boolean;
  /** Whether the element will be auto focused. */
  autoFocus?: boolean;
}

/**
 * Applies focus classes to a native child without adding wrapper markup. The focus ring class is
 * only applied when the user interacts with a keyboard.
 */
export function FocusRing({
  children,
  focusClass,
  focusRingClass,
  within,
  isTextInput,
  autoFocus,
}: FocusRingProps) {
  const { focusProps, isFocused, isFocusVisible } = useFocusRing({
    autoFocus,
    isTextInput,
    within,
  });
  const childProps = children.props as unknown as Record<string, unknown>;
  const activeClasses = [
    childProps.className ?? childProps.class,
    isFocused && focusClass,
    isFocusVisible && focusRingClass,
  ]
    .filter(Boolean)
    .join(' ');
  const props = mergeProps<Record<string, unknown>>(
    childProps,
    focusProps as Record<string, unknown>,
  );
  props.className = activeClasses || undefined;
  if ('class' in childProps) props.class = undefined;

  return cloneElement(children, props);
}
