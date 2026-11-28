/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { ComponentChildren } from 'preact';
import type { JSX } from '../preactTypes';
import { useLabel, type AriaLabelProps } from '../forms/useLabel';
import { useNumberFormatter } from '../i18n/formatters';

export interface AriaProgressBarProps extends Omit<AriaLabelProps, 'labelElementType'> {
  value?: number;
  minValue?: number;
  maxValue?: number;
  /** The content to display as the value's label (e.g. "1 of 4"). Strings become `aria-valuetext`. */
  valueLabel?: ComponentChildren;
  isIndeterminate?: boolean;
  /** The display format of the value label. @default { style: 'percent' } */
  formatOptions?: Intl.NumberFormatOptions;
  'aria-describedby'?: string;
  'aria-details'?: string;
}

const defaultFormat: Intl.NumberFormatOptions = { style: 'percent' };

export function useProgressBar(props: AriaProgressBarProps = {}) {
  const minValue = props.minValue ?? 0;
  const maxValue = props.maxValue ?? 100;
  const value = Math.min(maxValue, Math.max(minValue, props.value ?? minValue));
  const range = maxValue - minValue;
  const percentage = range === 0 ? 0 : (value - minValue) / range;
  const formatOptions = props.formatOptions ?? defaultFormat;
  const formatter = useNumberFormatter(formatOptions);
  // Progress bars are not form controls, so their visible label is not a <label>.
  const { fieldProps, labelProps } = useLabel({ ...props, labelElementType: 'span' });
  const valueLabel: ComponentChildren = props.isIndeterminate
    ? props.valueLabel
    : (props.valueLabel ??
      formatter.format(formatOptions.style === 'percent' ? percentage : value));
  const valueText =
    typeof valueLabel === 'string' || typeof valueLabel === 'number'
      ? String(valueLabel)
      : undefined;

  return {
    labelProps,
    valueLabel,
    /** The value as a fraction of the range, from 0 to 1. */
    percentage,
    progressBarProps: {
      ...fieldProps,
      role: 'progressbar' as const,
      'aria-describedby': props['aria-describedby'],
      'aria-details': props['aria-details'],
      'aria-valuemin': minValue,
      'aria-valuemax': maxValue,
      'aria-valuenow': props.isIndeterminate ? undefined : value,
      'aria-valuetext': props.isIndeterminate ? undefined : valueText,
    } satisfies JSX.HTMLAttributes<HTMLElement>,
  };
}
