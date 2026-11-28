/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject } from '../preactTypes';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useLocale } from '../i18n/I18nProvider';
import {
  calculatePosition,
  getRect,
  type Placement,
  type PlacementAxis,
  type PositionResult,
} from './calculatePosition';
import { px } from '../utils/px';

export type { Axis, Placement, PlacementAxis, SizeAxis } from './calculatePosition';

export interface AriaPositionProps {
  /** The ref for the element which the overlay positions itself with respect to. */
  targetRef: RefObject<Element | null>;
  /** The ref for the overlay element. */
  overlayRef: RefObject<Element | null>;
  /** A ref for the arrow element, used to measure the arrow size when `arrowSize` is not set. */
  arrowRef?: RefObject<Element | null>;
  /** A ref for the scrollable region within the overlay. @default overlayRef */
  scrollRef?: RefObject<Element | null>;
  /** The placement of the overlay with respect to its anchor element. @default 'bottom' */
  placement?: Placement;
  /** The placement padding that should be applied between the element and its surrounding container. @default 12 */
  containerPadding?: number;
  /** The additional offset applied along the main axis between the element and its anchor. @default 0 */
  offset?: number;
  /** The additional offset applied along the cross axis between the element and its anchor. @default 0 */
  crossOffset?: number;
  /** Whether the element should flip its orientation when there is insufficient room. @default true */
  shouldFlip?: boolean;
  /** Whether the overlay is open. @default true */
  isOpen?: boolean;
  /** Whether the overlay should update its position automatically. @default true */
  shouldUpdatePosition?: boolean;
  /** The element that should be used as the bounding container. @default document.body */
  boundaryElement?: Element;
  /** The maxHeight specified for the overlay element. */
  maxHeight?: number;
  /** Cross size of the overlay arrow in pixels. */
  arrowSize?: number;
  /** The minimum distance the arrow's edge should be from the edge of the overlay element. @default 0 */
  arrowBoundaryOffset?: number;
  /** Overrides the rect of the target, e.g. to position a context menu at the pointer. */
  getTargetRect?: (target: Element) => DOMRectReadOnly | null | undefined;
  /**
   * Handler that is called when the overlay should close, e.g. when a scrollable ancestor of the
   * trigger scrolls. Pass `null` to disable closing on scroll.
   */
  onClose?: (() => void) | null;
}

export interface PositionAria {
  overlayProps: JSX.HTMLAttributes<HTMLElement> & { 'data-placement'?: string };
  arrowProps: JSX.HTMLAttributes<HTMLElement>;
  placement: PlacementAxis | null;
  triggerAnchorPoint: { x: number; y: number } | null;
  updatePosition(): void;
}

interface ScrollAnchor {
  type: 'top' | 'bottom';
  offset: number;
}

/**
 * Backward compatibility: useOverlayTrigger shares its close function with useOverlayPosition so
 * it can close on scroll without forcing users to pass onClose.
 */
export const onCloseMap: WeakMap<Element, () => void> = new WeakMap();

function getVisualViewport() {
  return typeof window !== 'undefined' ? window.visualViewport : null;
}

function translateRTL(position: Placement, direction: 'ltr' | 'rtl'): Placement {
  if (direction === 'rtl') {
    return position.replace('start', 'right').replace('end', 'left') as Placement;
  }
  return position.replace('start', 'left').replace('end', 'right') as Placement;
}

function getActiveElement() {
  return typeof document === 'undefined' ? null : document.activeElement;
}

/**
 * Handles positioning overlays like popovers and menus relative to a trigger element, and
 * updating the position when the window resizes.
 */
export function useOverlayPosition(props: AriaPositionProps): PositionAria {
  const { direction } = useLocale();
  const {
    arrowSize,
    targetRef,
    overlayRef,
    arrowRef,
    scrollRef = overlayRef,
    placement = 'bottom',
    containerPadding = 12,
    shouldFlip = true,
    boundaryElement = typeof document !== 'undefined' ? document.body : null,
    offset = 0,
    crossOffset = 0,
    shouldUpdatePosition = true,
    isOpen = true,
    onClose,
    maxHeight,
    arrowBoundaryOffset = 0,
    getTargetRect,
  } = props;
  const [position, setPosition] = useState<PositionResult | null>(null);
  const getTargetRectRef = useRef(getTargetRect);
  getTargetRectRef.current = getTargetRect;

  const deps = [
    shouldUpdatePosition,
    placement,
    overlayRef.current,
    targetRef.current,
    arrowRef?.current,
    scrollRef.current,
    containerPadding,
    shouldFlip,
    boundaryElement,
    offset,
    crossOffset,
    isOpen,
    direction,
    maxHeight,
    arrowBoundaryOffset,
    arrowSize,
  ];

  // Record the visual viewport scale on open so positioning freezes while pinch zoomed.
  const lastScale = useRef(getVisualViewport()?.scale);
  useEffect(() => {
    if (isOpen) lastScale.current = getVisualViewport()?.scale;
  }, [isOpen]);

  const updatePosition = useCallback(() => {
    if (
      shouldUpdatePosition === false ||
      !isOpen ||
      !overlayRef.current ||
      !targetRef.current ||
      !boundaryElement
    ) {
      return;
    }
    if (getVisualViewport()?.scale !== lastScale.current) return;

    // Determine a scroll anchor based on the focused element, so that a focused element appears
    // to stay in place if the overlay height changes.
    let anchor: ScrollAnchor | null = null;
    const scrollNode = scrollRef.current;
    const active = getActiveElement();
    if (scrollNode && active && scrollNode.contains(active)) {
      const anchorRect = active.getBoundingClientRect();
      const scrollRect = scrollNode.getBoundingClientRect();
      anchor = { type: 'top', offset: anchorRect.top - scrollRect.top };
      if (anchor.offset > scrollRect.height / 2) {
        anchor = { type: 'bottom', offset: anchorRect.bottom - scrollRect.bottom };
      }
    }

    // Reset the previous max height (when not user defined) so content that populates after a
    // second render gets a correct max height and position.
    const overlay = overlayRef.current as HTMLElement;
    if (!maxHeight) {
      overlay.style.top = '0px';
      overlay.style.bottom = '';
      overlay.style.maxHeight = `${getVisualViewport()?.height ?? window.innerHeight}px`;
    }

    const result = calculatePosition({
      placement: translateRTL(placement, direction),
      overlayNode: overlay,
      targetNode: targetRef.current,
      scrollNode: scrollNode || overlay,
      padding: containerPadding,
      shouldFlip,
      boundaryElement,
      offset,
      crossOffset,
      maxHeight,
      arrowSize: arrowSize ?? (arrowRef?.current ? getRect(arrowRef.current, true).width : 0),
      arrowBoundaryOffset,
      targetRect: getTargetRectRef.current?.(targetRef.current),
    });
    if (!result.position) return;

    // Apply styles directly so positioning happens without waiting for a second render.
    overlay.style.top = '';
    overlay.style.bottom = '';
    overlay.style.left = '';
    overlay.style.right = '';
    for (const [key, value] of Object.entries(result.position)) {
      overlay.style.setProperty(key, `${value}px`);
    }
    overlay.style.maxHeight = result.maxHeight != null ? `${result.maxHeight}px` : '';

    // Restore the scroll position relative to the anchor element.
    const activeElement = getActiveElement();
    if (anchor && activeElement && scrollNode) {
      const anchorRect = activeElement.getBoundingClientRect();
      const scrollRect = scrollNode.getBoundingClientRect();
      const newOffset = anchorRect[anchor.type] - scrollRect[anchor.type];
      scrollNode.scrollTop += newOffset - anchor.offset;
    }

    // Trigger a second render anyway for arrow positioning.
    setPosition(result);
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  // Update position when anything changes.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(updatePosition, deps);

  // Update position on window resize.
  useLayoutEffect(() => {
    if (!isOpen) return;
    window.addEventListener('resize', updatePosition, false);
    return () => window.removeEventListener('resize', updatePosition, false);
  }, [isOpen, updatePosition]);

  // Update position when the overlay or target change size (they might need to flip).
  useLayoutEffect(() => {
    if (!isOpen || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => updatePosition());
    if (overlayRef.current) observer.observe(overlayRef.current);
    if (targetRef.current) observer.observe(targetRef.current);
    return () => observer.disconnect();
  }, [isOpen, updatePosition, overlayRef.current, targetRef.current]);

  // Reposition (and don't close on scroll) while the visual viewport is resizing, e.g. when the
  // iOS virtual keyboard appears.
  const isResizing = useRef(false);
  useLayoutEffect(() => {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const viewport = getVisualViewport();
    const onResize = () => {
      isResizing.current = true;
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        isResizing.current = false;
      }, 500);
      updatePosition();
    };
    const onScroll = () => {
      if (isResizing.current) onResize();
    };
    viewport?.addEventListener('resize', onResize);
    viewport?.addEventListener('scroll', onScroll);
    window.addEventListener('scroll', onScroll);
    return () => {
      clearTimeout(timeout);
      viewport?.removeEventListener('resize', onResize);
      viewport?.removeEventListener('scroll', onScroll);
      window.removeEventListener('scroll', onScroll);
    };
  }, [updatePosition]);

  const close = useCallback(() => {
    if (!isResizing.current) onClose?.();
  }, [onClose]);

  // When a scrollable ancestor of the trigger (or the window) scrolls, close the overlay;
  // otherwise its position would be incorrect.
  useCloseOnScroll({ triggerRef: targetRef, isOpen, onClose: onClose && close });

  // Lengths are written with units because Preact 11 no longer appends `px` to numbers.
  const offsets = position?.position;
  const overlayStyle: JSX.CSSProperties = {
    position: position ? 'absolute' : 'fixed',
    top: position ? px(offsets?.top) : '0px',
    left: position ? px(offsets?.left) : '0px',
    bottom: px(offsets?.bottom),
    right: px(offsets?.right),
    zIndex: 100000,
    maxHeight: position?.maxHeight != null ? px(position.maxHeight) : '100vh',
  };

  return {
    overlayProps: {
      style: overlayStyle,
      'data-placement': position?.placement,
    },
    placement: position?.placement ?? null,
    triggerAnchorPoint: position?.triggerAnchorPoint ?? null,
    arrowProps: {
      'aria-hidden': 'true',
      role: 'presentation',
      style: {
        left: px(position?.arrowOffsetLeft),
        top: px(position?.arrowOffsetTop),
      },
    },
    updatePosition,
  };
}

interface CloseOnScrollOptions {
  triggerRef: RefObject<Element | null>;
  isOpen?: boolean;
  onClose?: (() => void) | null;
}

/** @private Closes the overlay when a scrollable ancestor of the trigger scrolls. */
export function useCloseOnScroll({ triggerRef, isOpen, onClose }: CloseOnScrollOptions) {
  useEffect(() => {
    if (!isOpen || onClose === null) return;
    const initialRect = triggerRef.current?.getBoundingClientRect();
    const onScroll = (event: Event) => {
      // Ignore scrolling a region outside the trigger's tree.
      const target = event.target;
      if (!triggerRef.current || (target instanceof Node && !target.contains(triggerRef.current))) {
        return;
      }
      // Scroll events are dispatched a frame after the scroll happened. Focusing an off-screen
      // trigger scrolls it into view before its overlay opens, so ignore scroll events that did
      // not move the trigger since the overlay opened.
      // (Unmeasurable, zero-sized triggers always close.)
      const rect = triggerRef.current.getBoundingClientRect();
      const isMeasurable = rect.width > 0 || rect.height > 0;
      if (
        isMeasurable &&
        initialRect &&
        rect.top === initialRect.top &&
        rect.left === initialRect.left
      ) {
        return;
      }
      // Inputs scroll to keep the caret visible (e.g. in a combobox); ignore those.
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      const handler = onClose || onCloseMap.get(triggerRef.current);
      handler?.();
    };
    window.addEventListener('scroll', onScroll, true);
    return () => window.removeEventListener('scroll', onScroll, true);
  }, [isOpen, onClose, triggerRef]);
}
