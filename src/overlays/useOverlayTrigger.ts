/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject } from '../preactTypes';
import { useEffect } from 'preact/hooks';
import { useId } from '../utils/useId';
import { onCloseMap } from './useOverlayPosition';

export type OverlayTriggerType = 'dialog' | 'menu' | 'listbox' | 'tree' | 'grid';

/** Minimal overlay trigger state, compatible with React Stately's `OverlayTriggerState`. */
export interface OverlayTriggerStateLike {
  isOpen: boolean;
  open?(): void;
  close(): void;
  toggle(): void;
}

export interface AriaOverlayTriggerProps {
  /** Type of overlay that is opened by the trigger. */
  type: OverlayTriggerType;
  /** Whether the overlay is open. Optional when a state object is passed. */
  isOpen?: boolean;
  /** An id for the overlay element. Generated when omitted. */
  id?: string;
  isDisabled?: boolean;
  /** Called when the trigger toggles the overlay. Optional when a state object is passed. */
  onOpenChange?: (isOpen: boolean) => void;
}

export interface OverlayTriggerAria {
  triggerProps: JSX.ButtonHTMLAttributes<HTMLButtonElement>;
  overlayProps: JSX.HTMLAttributes<HTMLElement>;
}

function isState(value: unknown): value is OverlayTriggerStateLike {
  return (
    !!value &&
    typeof value === 'object' &&
    'isOpen' in value &&
    typeof (value as OverlayTriggerStateLike).toggle === 'function'
  );
}

/**
 * Handles the behavior and accessibility for an overlay trigger, e.g. a button that opens a
 * popover, menu, or other overlay positioned relative to the trigger.
 *
 * Supports `useOverlayTrigger(props, ref?)` and React Aria's `useOverlayTrigger(props, state, ref?)`.
 */
export function useOverlayTrigger(
  props: AriaOverlayTriggerProps,
  stateOrRef?: OverlayTriggerStateLike | RefObject<Element | null>,
  maybeRef?: RefObject<Element | null>,
): OverlayTriggerAria {
  const state = isState(stateOrRef) ? stateOrRef : undefined;
  const ref = state ? maybeRef : (stateOrRef as RefObject<Element | null> | undefined);
  const isOpen = state?.isOpen ?? props.isOpen ?? false;
  const overlayId = useId(props.id);

  const close = () => {
    if (state) state.close();
    else props.onOpenChange?.(false);
  };
  const toggle = () => {
    if (props.isDisabled) return;
    if (state) state.toggle();
    else props.onOpenChange?.(!isOpen);
  };

  // Share the close function with useOverlayPosition so it can close on scroll.
  useEffect(() => {
    if (ref?.current) onCloseMap.set(ref.current, close);
  });

  // ARIA 1.1 supports more aria-haspopup values, but screen readers often announce any value as a
  // menu, so only menus and listboxes get it (matching React Aria).
  let ariaHasPopup: undefined | boolean | 'listbox' = undefined;
  if (props.type === 'menu') ariaHasPopup = true;
  else if (props.type === 'listbox') ariaHasPopup = 'listbox';

  return {
    triggerProps: {
      'aria-haspopup': ariaHasPopup,
      'aria-expanded': isOpen,
      'aria-controls': isOpen ? overlayId : undefined,
      disabled: props.isDisabled,
      onClick: toggle,
    },
    overlayProps: {
      id: overlayId,
    },
  };
}
