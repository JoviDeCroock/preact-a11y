/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { cloneElement } from 'preact';
import type { Ref, VNode } from 'preact';
import { useRef } from 'preact/hooks';
import type { JSX } from '../preactTypes';
import type { PressProps } from '../types';
import { mergeProps } from '../utils/mergeProps';
import { mergeRefs } from '../utils/mergeRefs';
import { childRef, useFocusable, type FocusableOptions } from './useFocusable';
import { usePress } from './usePress';

export interface PressableProps extends PressProps, Omit<FocusableOptions, 'isDisabled'> {
  /** A single native Preact element. */
  children: VNode<JSX.HTMLAttributes<HTMLElement>>;
  /** Preact-native ref seam; no forwardRef compatibility layer is installed. */
  elementRef?: Ref<HTMLElement>;
}

/** Clones one native child and composes normalized press behavior into its existing props. */
export function Pressable({ children, elementRef, ...options }: PressableProps) {
  const localRef = useRef<HTMLElement>(null);
  const { pressProps } = usePress({ ...options, ref: localRef });
  const { focusableProps } = useFocusable(options, localRef);
  const props = mergeProps<Record<string, unknown>>(
    pressProps as Record<string, unknown>,
    focusableProps as Record<string, unknown>,
    children.props as unknown as Record<string, unknown>,
  );

  return cloneElement(children, {
    ...props,
    ref: mergeRefs(childRef(children), elementRef, localRef),
  });
}
