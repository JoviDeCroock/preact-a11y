/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { createElement, type ComponentChildren } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import type { JSX } from './preactTypes';
import { useFocusWithin } from './interactions/useFocusWithin';
import { mergeProps } from './utils/mergeProps';

const hiddenStyle: JSX.CSSProperties = {
  border: 0,
  clip: 'rect(0 0 0 0)',
  clipPath: 'inset(50%)',
  height: '1px',
  margin: '-1px',
  overflow: 'hidden',
  padding: 0,
  position: 'absolute',
  whiteSpace: 'nowrap',
  width: '1px',
};

export interface VisuallyHiddenProps extends Omit<JSX.HTMLAttributes<HTMLElement>, 'style'> {
  /** The content to visually hide. */
  children?: ComponentChildren;
  /** The element type for the container. @default 'span' */
  elementType?: keyof JSX.IntrinsicElements;
  /** Whether the element should become visible on focus, for example skip links. */
  isFocusable?: boolean;
  /** Styles merged over the hidden styles; applied alone while focused with `isFocusable`. */
  style?: JSX.CSSProperties;
}

export interface VisuallyHiddenAria {
  visuallyHiddenProps: Pick<JSX.HTMLAttributes<HTMLElement>, 'onfocusin' | 'onfocusout'> & {
    style?: JSX.CSSProperties;
  };
}

/**
 * Provides props for an element that hides its children visually but keeps content visible to
 * assistive technology. With `isFocusable`, the content is shown while focus is inside it.
 */
export function useVisuallyHidden(
  props: Pick<VisuallyHiddenProps, 'isFocusable' | 'style'> = {},
): VisuallyHiddenAria {
  const { style, isFocusable } = props;
  const [isFocused, setFocused] = useState(false);
  const { focusWithinProps } = useFocusWithin({
    isDisabled: !isFocusable,
    onFocusWithinChange: (value) => setFocused(value),
  });

  // If focused, don't hide the element.
  const combinedStyles = useMemo(() => {
    if (isFocused) return style;
    if (style) return { ...hiddenStyle, ...style };
    return hiddenStyle;
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [isFocused]);

  return { visuallyHiddenProps: { ...focusWithinProps, style: combinedStyles } };
}

/**
 * Hides its children visually, while keeping content visible to screen readers.
 */
export function VisuallyHidden({
  children,
  elementType = 'span',
  isFocusable,
  style,
  ...otherProps
}: VisuallyHiddenProps) {
  const { visuallyHiddenProps } = useVisuallyHidden({ isFocusable, style });
  return createElement(
    elementType,
    mergeProps<Record<string, unknown>>(
      otherProps as Record<string, unknown>,
      visuallyHiddenProps as Record<string, unknown>,
    ),
    children,
  );
}
