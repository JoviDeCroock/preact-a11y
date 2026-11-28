/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from '../preactTypes';
import type { PressEvent } from '../types';
import { getOwnerDocument, getOwnerWindow } from '../utils/domHelpers';
import { focusWithoutScrolling } from '../utils/focusWithoutScrolling';
import { mergeProps } from '../utils/mergeProps';
import { useGlobalListeners } from '../utils/useGlobalListeners';
import { usePress } from './usePress';

export interface LongPressEvent extends Omit<PressEvent, 'type' | 'continuePropagation'> {
  /** The type of long press event being fired. */
  type: 'longpressstart' | 'longpressend' | 'longpress';
}

export interface LongPressProps {
  /** Whether long press events should be disabled. */
  isDisabled?: boolean;
  /** The pointer type to accept. Defaults to both `mouse` and `touch`. */
  pointerType?: 'mouse' | 'touch';
  /** Handler that is called when a long press interaction starts. */
  onLongPressStart?: (event: LongPressEvent) => void;
  /**
   * Handler that is called when a long press interaction ends, either over the target or when
   * the pointer leaves the target.
   */
  onLongPressEnd?: (event: LongPressEvent) => void;
  /**
   * Handler that is called when the threshold time is met while the press is over the target.
   */
  onLongPress?: (event: LongPressEvent) => void;
  /**
   * The amount of time in milliseconds to wait before triggering a long press.
   * @default 500ms
   */
  threshold?: number;
  /**
   * A description for assistive techology users indicating that a long press action is
   * available, e.g. "Long press to open menu".
   */
  accessibilityDescription?: string;
}

export interface LongPressResult {
  /** Props to spread on the target element. */
  longPressProps: JSX.HTMLAttributes<HTMLElement>;
}

const DEFAULT_THRESHOLD = 500;
let descriptionId = 0;
const descriptionNodes = new Map<string, { refCount: number; element: HTMLElement }>();

/** Shares one hidden description node per distinct text and points `aria-describedby` at it. */
function useDescription(description?: string): JSX.HTMLAttributes<HTMLElement> {
  const [id, setId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!description || typeof document === 'undefined') return;
    let desc = descriptionNodes.get(description);
    if (!desc) {
      const element = document.createElement('div');
      element.id = `preact-a11y-description-${descriptionId++}`;
      element.style.display = 'none';
      element.textContent = description;
      document.body.appendChild(element);
      desc = { refCount: 0, element };
      descriptionNodes.set(description, desc);
    }
    desc.refCount++;
    setId(desc.element.id);
    const current = desc;
    return () => {
      if (--current.refCount === 0) {
        current.element.remove();
        descriptionNodes.delete(description);
      }
    };
  }, [description]);

  return { 'aria-describedby': description ? id : undefined };
}

function longPressEvent(event: PressEvent, type: LongPressEvent['type']): LongPressEvent {
  return {
    type,
    pointerType: event.pointerType,
    target: event.target,
    shiftKey: event.shiftKey,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    altKey: event.altKey,
    x: event.x,
    y: event.y,
    key: event.key,
    preventDefault: () => event.preventDefault(),
  };
}

/**
 * Handles long press interactions across mouse and touch devices. Supports a customizable time
 * threshold, accessibility description, and normalizes behavior across browsers and devices.
 */
export function useLongPress(props: LongPressProps = {}): LongPressResult {
  const {
    isDisabled,
    pointerType,
    onLongPressStart,
    onLongPressEnd,
    onLongPress,
    threshold = DEFAULT_THRESHOLD,
    accessibilityDescription,
  } = props;

  const timeRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { addGlobalListener, removeAllGlobalListeners } = useGlobalListeners();
  const isAcceptedPointerType = (event: PressEvent) =>
    pointerType
      ? event.pointerType === pointerType
      : event.pointerType === 'mouse' || event.pointerType === 'touch';

  useEffect(
    () => () => {
      if (timeRef.current) clearTimeout(timeRef.current);
    },
    [],
  );

  const { pressProps } = usePress({
    isDisabled,
    onPressStart(event) {
      event.continuePropagation();
      if (!isAcceptedPointerType(event)) return;
      onLongPressStart?.(longPressEvent(event, 'longpressstart'));

      timeRef.current = setTimeout(() => {
        // Prevent other usePress handlers from also handling this event.
        event.target.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));

        // The press has been converted to a long press, so the click that follows the pointer
        // release must not activate the element.
        addGlobalListener(event.target, 'click', (click: Event) => click.preventDefault(), {
          once: true,
        });

        // Ensure target is focused. On touch devices, browsers typically focus on pointer up.
        if (getOwnerDocument(event.target).activeElement !== event.target) {
          focusWithoutScrolling(event.target as HTMLElement);
        }

        onLongPress?.(longPressEvent(event, 'longpress'));
        timeRef.current = undefined;
      }, threshold);

      // Prevent context menu, which may be opened on long press on touch devices.
      if (event.pointerType === 'touch') {
        addGlobalListener(
          event.target,
          'contextmenu',
          (contextEvent: Event) => contextEvent.preventDefault(),
          { once: true },
        );
      }

      // If no contextmenu or click event follows the pointer release quickly, remove the
      // handlers so later interactions outside a long press are not prevented.
      addGlobalListener(
        getOwnerWindow(event.target),
        'pointerup',
        () => {
          setTimeout(() => removeAllGlobalListeners(), 100);
        },
        { once: true },
      );
    },
    onPressEnd(event) {
      if (timeRef.current) clearTimeout(timeRef.current);
      if (isAcceptedPointerType(event)) onLongPressEnd?.(longPressEvent(event, 'longpressend'));
    },
  });

  const descriptionProps = useDescription(
    onLongPress && !isDisabled ? accessibilityDescription : undefined,
  );

  return {
    longPressProps: mergeProps<Record<string, unknown>>(
      pressProps as Record<string, unknown>,
      descriptionProps as Record<string, unknown>,
    ) as JSX.HTMLAttributes<HTMLElement>,
  };
}
