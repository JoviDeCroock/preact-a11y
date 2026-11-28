/*
 * Copyright 2022 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject, TargetedFocusEvent } from '../preactTypes';
import { useLayoutEffect } from 'preact/hooks';
import { mergeProps } from '../utils/mergeProps';
import { ariaHideOutside, keepVisible } from './ariaHideOutside';
import { useOverlay } from './useOverlay';
import {
  useOverlayPosition,
  type AriaPositionProps,
  type PlacementAxis,
} from './useOverlayPosition';
import { usePreventScroll } from './usePreventScroll';

/** Minimal overlay trigger state, compatible with React Stately's `OverlayTriggerState`. */
export interface PopoverStateLike {
  isOpen: boolean;
  close(): void;
  /** A point to position the popover at instead of the trigger, e.g. for context menus. */
  point?: { x: number; y: number } | null;
}

export interface AriaPopoverProps extends Omit<
  AriaPositionProps,
  'targetRef' | 'overlayRef' | 'arrowRef' | 'isOpen' | 'onClose'
> {
  /** The ref for the element which the popover positions itself with respect to. */
  triggerRef: RefObject<Element | null>;
  /** The ref for the popover element. */
  popoverRef: RefObject<HTMLElement | null>;
  /** A ref for the popover arrow element. */
  arrowRef?: RefObject<HTMLElement | null>;
  /**
   * An optional ref for a group of popovers, e.g. submenus. When provided, it is used to detect
   * outside interactions and hide elements from assistive technology instead of the popoverRef.
   */
  groupRef?: RefObject<HTMLElement | null>;
  /** Whether the popover is open. Optional when an overlay state object is passed. */
  isOpen?: boolean;
  /**
   * Whether the popover is non-modal, i.e. elements outside it may be interacted with by
   * assistive technologies. Most popovers should not use this option.
   */
  isNonModal?: boolean;
  /**
   * Whether to close the popover when the user interacts outside it.
   * @default !isNonModal
   */
  isDismissable?: boolean;
  /** Whether pressing the Escape key to close the popover should be disabled. @default false */
  isKeyboardDismissDisabled?: boolean;
  /** Return false to keep the popover open after an interaction with the given element. */
  shouldCloseOnInteractOutside?: (element: Element) => boolean;
  /** Prevents the page from scrolling while a modal popover is open. @default true */
  shouldPreventScroll?: boolean;
  onFocusWithin?: (event: TargetedFocusEvent<HTMLElement>) => void;
  onBlurWithin?: (event: TargetedFocusEvent<HTMLElement>) => void;
  onFocusWithinChange?: (isFocusWithin: boolean) => void;
  /** Called when the popover should close. Optional when an overlay state object is passed. */
  onClose?: () => void;
  /** @private Set to 'SubmenuTrigger' for submenus. */
  trigger?: string;
}

export interface PopoverAria {
  /** Props for the popover element. */
  popoverProps: JSX.HTMLAttributes<HTMLDivElement>;
  /** Props for the popover tip arrow if any. */
  arrowProps: JSX.HTMLAttributes<HTMLDivElement>;
  /** Props to apply to the underlay element, if any. */
  underlayProps: JSX.HTMLAttributes<HTMLDivElement>;
  /** Placement of the popover with respect to the trigger. */
  placement: PlacementAxis | null;
  /** The origin of the target in the overlay's coordinate system. Useful for animations. */
  triggerAnchorPoint: { x: number; y: number } | null;
}

/**
 * Provides the behavior and accessibility implementation for a popover component: positioning,
 * dismissal, scroll locking and hiding content outside a modal popover.
 *
 * Supports both `usePopover(props)` and React Aria's `usePopover(props, state)`.
 */
export function usePopover(props: AriaPopoverProps, state?: PopoverStateLike): PopoverAria {
  const {
    triggerRef,
    popoverRef,
    arrowRef,
    groupRef,
    isNonModal,
    isDismissable,
    isOpen: isOpenProp,
    onClose: onCloseProp,
    isKeyboardDismissDisabled,
    shouldCloseOnInteractOutside,
    shouldPreventScroll = true,
    onFocusWithin,
    onBlurWithin,
    onFocusWithinChange,
    trigger,
    ...otherProps
  } = props;
  const isOpen = state?.isOpen ?? isOpenProp ?? false;
  const onClose = state ? state.close : onCloseProp;
  const isSubmenu = trigger === 'SubmenuTrigger';
  const interactionRef = groupRef ?? popoverRef;

  const { overlayProps, underlayProps } = useOverlay(
    {
      isOpen,
      onClose,
      shouldCloseOnBlur: true,
      isDismissable: isDismissable ?? (!isNonModal || isSubmenu),
      isKeyboardDismissDisabled,
      shouldCloseOnInteractOutside(element) {
        // Pressing the trigger toggles the popover itself.
        if (triggerRef.current?.contains(element)) return false;
        return shouldCloseOnInteractOutside?.(element) ?? true;
      },
    },
    interactionRef,
  );

  const point = state?.point;
  const position = useOverlayPosition({
    ...otherProps,
    targetRef: triggerRef,
    overlayRef: popoverRef,
    arrowRef,
    isOpen,
    // Modal popovers prevent scrolling; only non-modal popovers close when the trigger scrolls.
    onClose: isNonModal && !isSubmenu ? onClose : null,
    getTargetRect:
      otherProps.getTargetRect ?? (point ? () => new DOMRect(point.x, point.y, 0, 0) : undefined),
  });

  usePreventScroll({ isDisabled: isNonModal || !isOpen || !shouldPreventScroll });

  // A layout effect so that outside content is no longer inert by the time FocusScope restores
  // focus in the next frame; Preact defers passive effect cleanups until after paint.
  useLayoutEffect(() => {
    const element = interactionRef.current;
    if (!isOpen || !element) return;
    if (isNonModal) return keepVisible(element);
    return ariaHideOutside([element], { shouldUseInert: true });
  }, [interactionRef, isNonModal, isOpen]);

  const focusProps: JSX.HTMLAttributes<HTMLElement> = {
    onfocusin(event: TargetedFocusEvent<HTMLElement>) {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      onFocusWithin?.(event);
      onFocusWithinChange?.(true);
    },
    onfocusout(event: TargetedFocusEvent<HTMLElement>) {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      onBlurWithin?.(event);
      onFocusWithinChange?.(false);
    },
  };

  return {
    popoverProps: mergeProps(
      overlayProps as Record<string, unknown>,
      position.overlayProps as Record<string, unknown>,
      focusProps as Record<string, unknown>,
    ) as JSX.HTMLAttributes<HTMLDivElement>,
    arrowProps: position.arrowProps as JSX.HTMLAttributes<HTMLDivElement>,
    underlayProps: {
      ...underlayProps,
      style: { position: 'fixed', inset: 0 },
      'data-preact-a11y-underlay': true,
    } as JSX.HTMLAttributes<HTMLDivElement>,
    placement: position.placement,
    triggerAnchorPoint: position.triggerAnchorPoint,
  };
}
