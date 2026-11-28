/*
 * Copyright 2021 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX } from '../preactTypes';
import { useProgressBar, type AriaProgressBarProps } from './useProgressBar';

export interface AriaMeterProps extends Omit<AriaProgressBarProps, 'isIndeterminate'> {
  value: number;
}

export function useMeter(props: AriaMeterProps) {
  // A meter always has a known value.
  const result = useProgressBar({ ...props, isIndeterminate: false });
  return {
    labelProps: result.labelProps,
    valueLabel: result.valueLabel,
    percentage: result.percentage,
    meterProps: {
      ...result.progressBarProps,
      role: 'meter' as const,
    } satisfies JSX.HTMLAttributes<HTMLElement>,
  };
}
