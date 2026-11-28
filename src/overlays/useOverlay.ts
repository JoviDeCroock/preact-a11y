/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject, TargetedFocusEvent, TargetedKeyboardEvent } from '../preactTypes';
import { useEffect, useRef } from 'preact/hooks';
import { isElementInChildOfActiveScope } from './FocusScope';

export interface AriaOverlayProps {
  /** Whether the overlay is currently open. */
  isOpen?: boolean;
  /** Handler that is called when the overlay should close. */
  onClose?: () => void;
  /** Whether to close the overlay when the user interacts outside it. @default false */
  isDismissable?: boolean;
  /** Whether the overlay should close when focus is lost or moves outside it. */
  shouldCloseOnBlur?: boolean;
  /** Whether pressing the Escape key to close the overlay should be disabled. @default false */
  isKeyboardDismissDisabled?: boolean;
  /**
   * When the user interacts with the argument element outside of the overlay ref, return true if
   * onClose should be called. By default, onClose is always called on interaction outside.
   */
  shouldCloseOnInteractOutside?: (element: Element) => boolean;
}

export interface OverlayAria {
  /** Props to apply to the overlay container element. */
  overlayProps: JSX.HTMLAttributes<HTMLElement>;
  /** Props to apply to the underlay element, if any. */
  underlayProps: JSX.HTMLAttributes<HTMLElement>;
}

const visibleOverlays: RefObject<Element | null>[] = [];
const TOP_LAYER_SELECTOR = '[data-react-aria-top-layer], [data-preact-a11y-top-layer]';

function isValidOutsideEvent(event: PointerEvent | MouseEvent, ref: RefObject<Element | null>) {
  if (event.button > 0) return false;
  const target = event.target as Element | null;
  if (target) {
    // Ignore targets that were removed from the document, e.g. by the press itself.
    const ownerDocument = target.ownerDocument;
    if (!ownerDocument || !ownerDocument.documentElement.contains(target)) return false;
    // Interactions within a top layer element (e.g. toasts) never dismiss overlays.
    if (target.closest?.(TOP_LAYER_SELECTOR)) return false;
  }
  if (!ref.current) return false;
  return !event.composedPath().includes(ref.current);
}

/**
 * Provides the behavior for overlays such as dialogs, popovers, and menus. Hides the overlay when
 * the user interacts outside it, when the Escape key is pressed, or optionally on blur. Only the
 * top-most overlay closes at once.
 */
export function useOverlay(props: AriaOverlayProps, ref: RefObject<Element | null>): OverlayAria {
  const {
    shouldCloseOnBlur,
    isOpen = true,
    isDismissable = false,
    isKeyboardDismissDisabled = false,
  } = props;

  const latest = useRef(props);
  latest.current = props;
  const lastVisibleOverlay = useRef<RefObject<Element | null> | undefined>(undefined);

  // Add the overlay ref to the stack of visible overlays on mount, and remove on unmount.
  useEffect(() => {
    if (!isOpen || visibleOverlays.includes(ref)) return;
    visibleOverlays.push(ref);
    return () => {
      const index = visibleOverlays.indexOf(ref);
      if (index >= 0) visibleOverlays.splice(index, 1);
    };
  }, [isOpen, ref]);

  // Only hide the overlay when it is the top-most visible overlay in the stack.
  const onHide = () => {
    if (visibleOverlays.at(-1) === ref) latest.current.onClose?.();
  };

  const shouldClose = (element: Element) =>
    !latest.current.shouldCloseOnInteractOutside ||
    latest.current.shouldCloseOnInteractOutside(element);

  const isInteractOutsideEnabled = isDismissable && isOpen;

  // Close when the user presses outside the overlay (pointerdown followed by click).
  useEffect(() => {
    if (!isInteractOutsideEnabled) return;
    const doc = ref.current?.ownerDocument ?? document;
    let isPointerDown = false;

    const onPointerDown = (event: PointerEvent | MouseEvent) => {
      if (!isValidOutsideEvent(event, ref)) return;
      const topMost = visibleOverlays.at(-1);
      lastVisibleOverlay.current = topMost;
      if (shouldClose(event.target as Element) && topMost === ref) {
        // Prevent the outside element from reacting to the press that dismisses this overlay.
        event.stopPropagation();
      }
      isPointerDown = true;
    };

    const onClick = (event: MouseEvent) => {
      if (isPointerDown && isValidOutsideEvent(event, ref)) {
        if (shouldClose(event.target as Element)) {
          if (visibleOverlays.at(-1) === ref) event.stopPropagation();
          if (lastVisibleOverlay.current === ref) onHide();
        }
        lastVisibleOverlay.current = undefined;
      }
      isPointerDown = false;
    };

    const hasPointerEvents = typeof PointerEvent !== 'undefined';
    const startEvent = hasPointerEvents ? 'pointerdown' : 'mousedown';
    doc.addEventListener(startEvent, onPointerDown as EventListener, true);
    doc.addEventListener('click', onClick, true);
    return () => {
      doc.removeEventListener(startEvent, onPointerDown as EventListener, true);
      doc.removeEventListener('click', onClick, true);
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [isInteractOutsideEnabled, ref]);

  const overlayProps: JSX.HTMLAttributes<HTMLElement> = {
    onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
      if (event.key !== 'Escape' || event.isComposing) return;
      if (isKeyboardDismissDisabled) return;
      event.preventDefault();
      event.stopPropagation();
      onHide();
    },
  };

  if (shouldCloseOnBlur) {
    // oxlint-disable-next-line unicorn/prefer-add-event-listener -- a Preact JSX prop, not a DOM handler
    overlayProps.onfocusout = (event: TargetedFocusEvent<HTMLElement>) => {
      const relatedTarget = event.relatedTarget as Element | null;
      if (event.currentTarget.contains(relatedTarget)) return;
      // Do not close if focus is lost to the body (switching tabs, VoiceOver quirks); outside
      // presses on the body are handled by the interact outside logic. Also keep the overlay open
      // when focus moves into a child focus scope (e.g. a menu inside a dialog).
      if (!relatedTarget || isElementInChildOfActiveScope(relatedTarget)) return;
      if (shouldClose(relatedTarget)) latest.current.onClose?.();
    };
  }

  return {
    overlayProps,
    underlayProps: {},
  };
}
