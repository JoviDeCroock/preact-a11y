/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, TargetedPointerEvent } from '../preactTypes';
import { useId } from '../utils/useId';
import type { TooltipTriggerState } from './useTooltipTriggerState';

export interface AriaTooltipProps {
  id?: string;
  isOpen?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-details'?: string;
}

export interface TooltipAria {
  tooltipProps: JSX.HTMLAttributes<HTMLDivElement>;
}

/**
 * Provides the accessibility implementation for a tooltip. When a tooltip trigger state is passed,
 * hovering the tooltip keeps it open.
 */
export function useTooltip(props: AriaTooltipProps = {}, state?: TooltipTriggerState): TooltipAria {
  const id = useId(props.id);
  return {
    tooltipProps: {
      id,
      role: 'tooltip',
      'aria-label': props['aria-label'],
      'aria-labelledby': props['aria-labelledby'],
      'aria-describedby': props['aria-describedby'],
      'aria-details': props['aria-details'],
      ...(state
        ? {
            onpointerenter(event: TargetedPointerEvent<HTMLDivElement>) {
              if (event.pointerType !== 'touch') state.open(true);
            },
            onpointerleave(event: TargetedPointerEvent<HTMLDivElement>) {
              if (event.pointerType !== 'touch') state.close();
            },
          }
        : {}),
    },
  };
}
