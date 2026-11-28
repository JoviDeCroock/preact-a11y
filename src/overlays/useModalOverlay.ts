/*
 * Copyright 2022 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject } from '../preactTypes';
import { useLayoutEffect } from 'preact/hooks';
import { mergeProps } from '../utils/mergeProps';
import { ariaHideOutside, keepVisible } from './ariaHideOutside';
import { useOverlayFocusContain } from './Overlay';
import { useModal } from './useModal';
import { useOverlay } from './useOverlay';
import { usePreventScroll } from './usePreventScroll';

/** Minimal overlay trigger state, compatible with React Stately's `OverlayTriggerState`. */
export interface OverlayTriggerStateLike {
  isOpen: boolean;
  close(): void;
}

export interface AriaModalOverlayProps {
  /** Whether the modal is open. Optional when an overlay state object is passed. */
  isOpen?: boolean;
  /** Whether to close the modal when the user interacts outside it. @default false */
  isDismissable?: boolean;
  /** Whether pressing the Escape key to close the modal should be disabled. @default false */
  isKeyboardDismissDisabled?: boolean;
  shouldCloseOnInteractOutside?: (element: Element) => boolean;
  /** Set to false to keep the page scrollable while the modal is open. */
  shouldPreventScroll?: boolean;
  /**
   * Whether the modal is performing an entry animation. Content outside is not hidden from
   * assistive technology until the animation completes.
   */
  isEntering?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  role?: 'dialog' | 'alertdialog';
  /** Called when the modal should close. Optional when an overlay state object is passed. */
  onClose?: () => void;
}

export interface ModalOverlayAria {
  modalProps: JSX.HTMLAttributes<HTMLElement>;
  underlayProps: JSX.HTMLAttributes<HTMLElement>;
}

function isRefObject(value: unknown): value is RefObject<HTMLElement | null> {
  return !!value && typeof value === 'object' && 'current' in value && !('isOpen' in value);
}

/**
 * Provides the behavior and accessibility implementation for a modal component: dismissal,
 * scroll locking, focus containment within the nearest `Overlay`, and hiding content outside.
 *
 * Supports both `useModalOverlay(props, ref)` and React Aria's `useModalOverlay(props, state, ref)`.
 */
export function useModalOverlay(
  props: AriaModalOverlayProps,
  stateOrRef: OverlayTriggerStateLike | RefObject<HTMLElement | null>,
  maybeRef?: RefObject<HTMLElement | null>,
): ModalOverlayAria {
  const state = isRefObject(stateOrRef) ? undefined : stateOrRef;
  const ref = (isRefObject(stateOrRef) ? stateOrRef : maybeRef)!;
  const isOpen = state?.isOpen ?? props.isOpen ?? true;
  const onClose = state ? state.close : props.onClose;

  const { overlayProps, underlayProps } = useOverlay({ ...props, isOpen, onClose }, ref);
  const { modalProps } = useModal({
    role: props.role,
    'aria-label': props['aria-label'],
    'aria-labelledby': props['aria-labelledby'],
    'aria-describedby': props['aria-describedby'],
    isDisabled: !isOpen,
  });

  usePreventScroll({ isDisabled: !isOpen || props.shouldPreventScroll === false });
  useOverlayFocusContain();

  const { isEntering } = props;
  // A layout effect so that outside content is no longer inert by the time FocusScope restores
  // focus in the next frame; Preact defers passive effect cleanups until after paint.
  useLayoutEffect(() => {
    if (!isOpen || !ref.current) return;
    // Prevent a parent modal from hiding this one while it is entering.
    if (isEntering) return keepVisible(ref.current);
    return ariaHideOutside([ref.current], { shouldUseInert: true });
  }, [isOpen, isEntering, ref]);

  return {
    modalProps: mergeProps(
      overlayProps as Record<string, unknown>,
      modalProps as Record<string, unknown>,
    ) as JSX.HTMLAttributes<HTMLElement>,
    underlayProps: {
      ...underlayProps,
      style: { position: 'fixed', inset: 0 },
      'data-preact-a11y-underlay': true,
    } as JSX.HTMLAttributes<HTMLElement>,
  };
}
