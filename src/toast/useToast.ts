/*
 * Copyright 2023 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject, TargetedKeyboardEvent } from '../preactTypes';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useId } from '../utils/useId';

/**
 * `'assertive'` (and the default) announce the toast content with `role="alert"`, matching React
 * Aria. `'polite'` opts into `role="status"` for low-priority notifications.
 */
export type ToastPriority = 'polite' | 'assertive';

/** Minimal timer, compatible with React Stately's toast `Timer`. */
export interface ToastTimerLike {
  reset(delay: number): void;
  pause(): void;
  resume?(): void;
}

/** A queued toast, compatible with React Stately's `QueuedToast`. */
export interface QueuedToastLike {
  key: string;
  timeout?: number;
  timer?: ToastTimerLike;
}

/** Minimal toast state, compatible with React Stately's `ToastState`. */
export interface ToastStateLike {
  close(key: string): void;
}

export interface AriaToastProps {
  /** The toast id. Required unless `toast` is passed (React Aria style). */
  id?: string;
  /** A queued toast from a toast queue; when provided, `state.close(toast.key)` closes it. */
  toast?: QueuedToastLike;
  priority?: ToastPriority;
  /** Auto-dismiss timeout in milliseconds. */
  timeout?: number;
  /** Pauses the auto-dismiss timer, e.g. while the region is hovered or focused. */
  isPaused?: boolean;
  /** Accessible label of the close button. @default 'Close notification' */
  closeLabel?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-details'?: string;
  /** Called when the toast should close. Optional when a toast state is passed. */
  onClose?: () => void;
}

export interface ToastAria {
  toastProps: JSX.HTMLAttributes<HTMLElement>;
  contentProps: JSX.HTMLAttributes<HTMLElement>;
  titleProps: JSX.HTMLAttributes<HTMLElement>;
  descriptionProps: JSX.HTMLAttributes<HTMLElement>;
  closeButtonProps: JSX.ButtonHTMLAttributes<HTMLButtonElement>;
}

function isRefObject(value: unknown): value is RefObject<HTMLElement | null> {
  return !!value && typeof value === 'object' && 'current' in value;
}

/**
 * Provides the behavior and accessibility implementation for a toast: an `alertdialog` labelled by
 * its title and described by its description, with live-region content and an auto-dismiss timer.
 *
 * Supports `useToast(props, ref?)` and React Aria's `useToast({toast}, state, ref)`.
 */
export function useToast(
  props: AriaToastProps,
  stateOrRef?: ToastStateLike | RefObject<HTMLElement | null>,
  _ref?: RefObject<HTMLElement | null>,
): ToastAria {
  const state = isRefObject(stateOrRef) ? undefined : stateOrRef;
  const key = props.toast?.key ?? props.id ?? '';
  const timeout = props.toast?.timeout ?? props.timeout;
  const timer = props.toast?.timer;
  const generatedId = useId();
  const titleId = `${generatedId}-title`;
  const descriptionId = `${generatedId}-description`;
  const close = () => {
    if (state && props.toast) state.close(props.toast.key);
    else props.onClose?.();
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  // NVDA only announces the toast if the live content changes from hidden to visible after mount.
  const [isVisible, setVisible] = useState(false);
  useLayoutEffect(() => {
    setVisible(true);
  }, []);

  // External (React Stately style) timers.
  useEffect(() => {
    if (timer == null || timeout == null) return;
    timer.reset(timeout);
    return () => timer.pause();
  }, [timer, timeout]);

  // Built-in timer for the hook-only API: pausing keeps the remaining time.
  const remaining = useRef(timeout);
  const startedAt = useRef(0);
  useEffect(() => {
    remaining.current = timeout;
  }, [key, timeout]);
  useEffect(() => {
    if (timer || props.isPaused || remaining.current == null || remaining.current <= 0) return;
    startedAt.current = Date.now();
    const handle = setTimeout(() => closeRef.current(), remaining.current);
    return () => {
      clearTimeout(handle);
      remaining.current = Math.max(0, (remaining.current ?? 0) - (Date.now() - startedAt.current));
    };
  }, [key, props.isPaused, timeout, timer]);

  return {
    toastProps: {
      role: 'alertdialog',
      tabIndex: 0,
      'aria-modal': 'false',
      'aria-label': props['aria-label'],
      'aria-labelledby': props['aria-labelledby'] || titleId,
      'aria-describedby': props['aria-describedby'] || descriptionId,
      'aria-details': props['aria-details'],
      onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
        if (event.key === 'Escape') {
          event.preventDefault();
          close();
        }
      },
    },
    contentProps: {
      role: props.priority === 'polite' ? 'status' : 'alert',
      'aria-atomic': 'true',
      'aria-hidden': isVisible ? undefined : 'true',
    },
    titleProps: { id: titleId },
    descriptionProps: { id: descriptionId },
    closeButtonProps: {
      type: 'button',
      'aria-label': props.closeLabel ?? 'Close notification',
      onClick: close,
    },
  };
}
