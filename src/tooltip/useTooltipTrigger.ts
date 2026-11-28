/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject, TargetedPointerEvent } from '../preactTypes';
import { useEffect, useRef } from 'preact/hooks';
import {
  getInteractionModality,
  isFocusVisible,
  setupModalityListeners,
} from '../overlays/focusUtils';
import { useId } from '../utils/useId';
import {
  useTooltipTriggerState,
  type TooltipTriggerState,
  type TooltipTriggerStateProps,
} from './useTooltipTriggerState';

export interface AriaTooltipTriggerProps extends TooltipTriggerStateProps {
  /** An id for the tooltip element. Generated when omitted. */
  id?: string;
  /** Whether the tooltip should be disabled, independent from the trigger. */
  isDisabled?: boolean;
  /**
   * By default, opens for both focus and hover. Can be made to open only for focus.
   * `'all'` is accepted as an alias of the default for backwards compatibility.
   */
  trigger?: 'focus' | 'hover' | 'all';
  /** Whether the tooltip should close when the trigger is pressed. @default true */
  shouldCloseOnPress?: boolean;
}

export interface TooltipTriggerAria {
  /** Props for the trigger element. */
  triggerProps: JSX.HTMLAttributes<HTMLElement>;
  /** Props for the tooltip element (its id); pass them to `useTooltip`. */
  tooltipProps: { id: string };
  /** Hover props for the tooltip element so it stays open while hovered. */
  tooltipHoverProps: JSX.HTMLAttributes<HTMLElement>;
  tooltipId: string;
  isOpen: boolean;
  /** The tooltip state, created internally unless one was passed in. */
  state: TooltipTriggerState;
  open(): void;
  close(): void;
}

function isTooltipState(value: unknown): value is TooltipTriggerState {
  return (
    !!value &&
    typeof value === 'object' &&
    typeof (value as TooltipTriggerState).open === 'function' &&
    typeof (value as TooltipTriggerState).close === 'function' &&
    'isOpen' in value
  );
}

/**
 * Handles the behavior and accessibility for a tooltip trigger: shows on hover after a (globally
 * shared) warmup delay, immediately on keyboard focus, hides on blur, press, and Escape.
 *
 * Supports `useTooltipTrigger(props, ref?)`, which manages state internally, and React Aria's
 * `useTooltipTrigger(props, state, ref)`.
 */
export function useTooltipTrigger(
  props: AriaTooltipTriggerProps = {},
  stateOrRef?: TooltipTriggerState | RefObject<Element | null>,
  _ref?: RefObject<Element | null>,
): TooltipTriggerAria {
  const { isDisabled, trigger, shouldCloseOnPress = true } = props;
  const tooltipId = useId(props.id);
  const internalState = useTooltipTriggerState(props);
  const state = isTooltipState(stateOrRef) ? stateOrRef : internalState;

  const isHovered = useRef(false);
  const isFocused = useRef(false);
  const pendingHover = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    setupModalityListeners();
  }, []);

  const handleShow = () => {
    if (isDisabled) return;
    if (isHovered.current || isFocused.current) state.open(isFocused.current);
  };

  const handleHide = (immediate?: boolean) => {
    if (!isHovered.current && !isFocused.current) state.close(immediate);
  };

  // Escape after clicking something can give it keyboard focus; dismiss on Escape anywhere.
  useEffect(() => {
    if (!state.isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        stateRef.current.close(true);
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [state.isOpen]);

  const startHover = () => {
    isHovered.current = true;
    pendingHover.current = false;
    handleShow();
  };

  const onPressStart = () => {
    if (!shouldCloseOnPress) return;
    // No matter how the trigger is pressed, close the tooltip.
    isFocused.current = false;
    isHovered.current = false;
    pendingHover.current = false;
    handleHide(true);
  };

  const triggerProps: JSX.HTMLAttributes<HTMLElement> = {
    'aria-describedby': state.isOpen ? tooltipId : undefined,
    onpointerenter(event: TargetedPointerEvent<HTMLElement>) {
      if (trigger === 'focus' || isDisabled || event.pointerType === 'touch') return;
      // A hover that starts while the keyboard is in use may be caused by content moving under a
      // stationary pointer; only treat it as a hover once the pointer actually moves.
      if (getInteractionModality() === 'keyboard') {
        pendingHover.current = true;
        isHovered.current = false;
        return;
      }
      startHover();
    },
    onPointerMove(event: TargetedPointerEvent<HTMLElement>) {
      if (pendingHover.current && event.pointerType !== 'touch') startHover();
    },
    onpointerleave(event: TargetedPointerEvent<HTMLElement>) {
      if (trigger === 'focus' || event.pointerType === 'touch') return;
      pendingHover.current = false;
      // No matter how the trigger is left, close the tooltip.
      isFocused.current = false;
      isHovered.current = false;
      handleHide();
    },
    onPointerDown: onPressStart,
    onKeyDown: onPressStart,
    onFocus() {
      if (isDisabled) return;
      if (isFocusVisible()) {
        isFocused.current = true;
        handleShow();
      }
    },
    onBlur() {
      isFocused.current = false;
      isHovered.current = false;
      handleHide(true);
    },
  };

  const tooltipHoverProps: JSX.HTMLAttributes<HTMLElement> = {
    onpointerenter(event: TargetedPointerEvent<HTMLElement>) {
      if (event.pointerType !== 'touch') state.open(true);
    },
    onpointerleave(event: TargetedPointerEvent<HTMLElement>) {
      if (event.pointerType !== 'touch') state.close();
    },
  };

  return {
    triggerProps,
    tooltipProps: { id: tooltipId },
    tooltipHoverProps,
    tooltipId,
    isOpen: state.isOpen,
    state,
    open: () => state.open(true),
    close: () => state.close(true),
  };
}
