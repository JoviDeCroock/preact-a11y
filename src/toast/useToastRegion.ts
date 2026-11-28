/*
 * Copyright 2023 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject, TargetedFocusEvent, TargetedPointerEvent } from '../preactTypes';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useLandmark } from '../landmark/useLandmark';
import {
  focusWithoutScrolling,
  getInteractionModality,
  setupModalityListeners,
} from '../overlays/focusUtils';

/** Minimal toast queue state, compatible with React Stately's `ToastState`. */
export interface ToastRegionStateLike {
  visibleToasts: ReadonlyArray<{ key: string }>;
  pauseAll(): void;
  resumeAll(): void;
}

export interface AriaToastRegionProps {
  /** Keys of the visible toasts, in render order. Optional when a toast state is passed. */
  toastIds?: readonly string[];
  /** An accessibility label for the toast region. @default 'Notifications (n)' */
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

export interface ToastRegionAria {
  regionProps: JSX.HTMLAttributes<HTMLElement> & { 'data-preact-a11y-top-layer': true };
  /** Whether toast timers should be paused because the region is hovered or focused. */
  isPaused: boolean;
}

function isRefObject(value: unknown): value is RefObject<HTMLElement | null> {
  return !!value && typeof value === 'object' && 'current' in value;
}

/**
 * Provides the behavior and accessibility implementation for a toast region: a labelled landmark
 * reachable with F6, which pauses timers while hovered or focused, keeps focus on a remaining toast
 * when the focused one closes, and restores focus when the last toast closes.
 *
 * Supports `useToastRegion(props, ref)` and React Aria's `useToastRegion(props, state, ref)`.
 */
export function useToastRegion(
  props: AriaToastRegionProps,
  stateOrRef: ToastRegionStateLike | RefObject<HTMLElement | null>,
  maybeRef?: RefObject<HTMLElement | null>,
): ToastRegionAria {
  const state = isRefObject(stateOrRef) ? undefined : stateOrRef;
  const ref = (isRefObject(stateOrRef) ? stateOrRef : maybeRef)!;
  const toastIds: readonly string[] =
    props.toastIds ?? state?.visibleToasts.map((toast) => toast.key) ?? [];

  const { landmarkProps } = useLandmark(
    {
      role: 'region',
      'aria-label': props['aria-label'] || `Notifications (${toastIds.length})`,
      'aria-labelledby': props['aria-labelledby'],
    },
    ref as RefObject<HTMLElement>,
  );

  const [isHovered, setHovered] = useState(false);
  const [isFocusWithin, setFocusWithin] = useState(false);
  const isPaused = isHovered || isFocusWithin;
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    setupModalityListeners();
  }, []);

  useEffect(() => {
    if (!stateRef.current) return;
    if (isPaused) stateRef.current.pauseAll();
    else stateRef.current.resumeAll();
  }, [isPaused]);

  // If a focused toast is removed, move focus to the next (newer) toast, or the previous toast.
  const toasts = useRef<HTMLElement[]>([]);
  const prevToastIds = useRef(toastIds);
  const focusedToast = useRef<number | null>(null);
  const lastFocused = useRef<HTMLElement | null>(null);
  const toastIdsKey = toastIds.join('\u0000');

  useLayoutEffect(() => {
    if (focusedToast.current === -1 || toastIds.length === 0 || !ref.current) {
      toasts.current = [];
      prevToastIds.current = toastIds;
      return;
    }
    toasts.current = Array.from(ref.current.querySelectorAll<HTMLElement>('[role="alertdialog"]'));
    const previous = prevToastIds.current;
    if (previous.length === toastIds.length && toastIds.every((id, i) => id === previous[i])) {
      prevToastIds.current = toastIds;
      return;
    }

    const allToasts = previous.map((id, i) => ({ id, i, isRemoved: !toastIds.includes(id) }));
    const removedFocusedToastIndex = allToasts.findIndex(
      (toast) => toast.i === focusedToast.current && toast.isRemoved,
    );

    if (removedFocusedToastIndex > -1) {
      // In pointer modality, move focus out of the region so auto-dismiss timers resume.
      if (getInteractionModality() === 'pointer' && lastFocused.current?.isConnected) {
        focusWithoutScrolling(lastFocused.current);
      } else {
        let i = 0;
        let nextToast: number | undefined;
        let prevToast: number | undefined;
        while (i <= removedFocusedToastIndex) {
          if (!allToasts[i]!.isRemoved) prevToast = Math.max(0, i - 1);
          i++;
        }
        while (i < allToasts.length) {
          if (!allToasts[i]!.isRemoved) {
            nextToast = i - 1;
            break;
          }
          i++;
        }
        // With one toast at a time both are undefined, but the index must be 0.
        if (prevToast === undefined && nextToast === undefined) prevToast = 0;

        if (prevToast !== undefined && prevToast >= 0 && prevToast < toasts.current.length) {
          focusWithoutScrolling(toasts.current[prevToast]);
        } else if (nextToast !== undefined && nextToast >= 0 && nextToast < toasts.current.length) {
          focusWithoutScrolling(toasts.current[nextToast]);
        }
      }
    }
    prevToastIds.current = toastIds;
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [toastIdsKey, ref]);

  const restoreLastFocused = () => {
    const target = lastFocused.current;
    lastFocused.current = null;
    if (!target?.isConnected) return;
    if (getInteractionModality() === 'pointer') focusWithoutScrolling(target);
    else target.focus();
  };

  // When the last toast closes or the region unmounts, restore focus to the element that was
  // focused before focus moved into the region.
  useEffect(() => {
    if (toastIds.length === 0 && lastFocused.current?.isConnected) {
      const active = lastFocused.current.ownerDocument.activeElement;
      // Only restore if focus was lost (to the body) rather than moved elsewhere on purpose.
      if (
        !active ||
        active === lastFocused.current.ownerDocument.body ||
        ref.current?.contains(active)
      ) {
        restoreLastFocused();
      } else {
        lastFocused.current = null;
      }
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [ref, toastIds.length]);

  useEffect(() => {
    const region = ref.current;
    return () => {
      const target = lastFocused.current;
      const active = target?.ownerDocument.activeElement;
      // Hook cleanups run before the region leaves the DOM, so focus may still be inside it.
      if (
        target &&
        (!active || active === target.ownerDocument.body || (region && region.contains(active)))
      ) {
        restoreLastFocused();
      }
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [ref]);

  return {
    regionProps: {
      ...landmarkProps,
      tabIndex: -1,
      // A "top layer" region is never aria-hidden by modals, may receive focus outside a
      // containing FocusScope, and does not dismiss overlays when pressed.
      'data-preact-a11y-top-layer': true,
      onpointerenter(event: TargetedPointerEvent<HTMLElement>) {
        if (event.pointerType !== 'touch') setHovered(true);
      },
      onpointerleave(event: TargetedPointerEvent<HTMLElement>) {
        if (event.pointerType !== 'touch') setHovered(false);
      },
      onfocusin(event: TargetedFocusEvent<HTMLElement>) {
        const target = (event.target as Element).closest('[role="alertdialog"]');
        focusedToast.current = toasts.current.findIndex((toast) => toast === target);
        if (focusedToast.current === -1 && target && ref.current) {
          toasts.current = Array.from(
            ref.current.querySelectorAll<HTMLElement>('[role="alertdialog"]'),
          );
          focusedToast.current = toasts.current.findIndex((toast) => toast === target);
        }
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          lastFocused.current = (event.relatedTarget as HTMLElement | null) ?? lastFocused.current;
          setFocusWithin(true);
        }
      },
      onfocusout(event: TargetedFocusEvent<HTMLElement>) {
        // Focus lost to the body (relatedTarget null) may mean the focused toast is being removed;
        // keep tracking it so focus can move to a remaining toast.
        if (event.relatedTarget) focusedToast.current = -1;
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        setFocusWithin(false);
        // Keep the restore target when focus is lost to the body (e.g. the focused toast was
        // removed); clear it when the user moved focus elsewhere on purpose.
        if (event.relatedTarget) lastFocused.current = null;
      },
    },
    isPaused,
  };
}
