/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { useMemo, useRef } from 'preact/hooks';
import type { JSX, TargetedKeyboardEvent, TargetedPointerEvent } from '../preactTypes';
import type { PointerType } from '../types';
import { getEventTarget, getOwnerWindow } from '../utils/domHelpers';
import { useGlobalListeners } from '../utils/useGlobalListeners';
import { disableTextSelection, restoreTextSelection } from './textSelection';

export interface MoveEvent {
  /** The type of move event being fired. */
  type: 'movestart' | 'move' | 'moveend';
  /** The pointer type that triggered the move event. */
  pointerType: PointerType;
  /** The element that received the interaction. Preact A11y extension. */
  target: Element;
  /** The amount moved in the X direction since the last event (0 for start and end events). */
  deltaX: number;
  /** The amount moved in the Y direction since the last event (0 for start and end events). */
  deltaY: number;
  /** Whether the shift keyboard modifier was held during the move event. */
  shiftKey: boolean;
  /** Whether the ctrl keyboard modifier was held during the move event. */
  ctrlKey: boolean;
  /** Whether the meta keyboard modifier was held during the move event. */
  metaKey: boolean;
  /** Whether the alt keyboard modifier was held during the move event. */
  altKey: boolean;
}

export interface MoveEvents {
  /** Handler that is called when a move interaction starts. */
  onMoveStart?: (event: MoveEvent) => void;
  /** Handler that is called when the element is moved. */
  onMove?: (event: MoveEvent) => void;
  /** Handler that is called when a move interaction ends. */
  onMoveEnd?: (event: MoveEvent) => void;
}

export interface MoveProps extends MoveEvents {
  /** Whether move events should be disabled. Preact A11y extension. */
  isDisabled?: boolean;
}

export interface MoveResult {
  /** Props to spread on the target element. */
  moveProps: Pick<JSX.HTMLAttributes<HTMLElement>, 'onKeyDown' | 'onPointerDown'>;
}

interface Modifiers {
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

/**
 * Handles move interactions across mouse, touch, and keyboard, including dragging with the mouse
 * or touch, and using the arrow keys. Normalizes behavior across browsers and platforms, and
 * ignores emulated mouse events on touch devices.
 */
export function useMove(props: MoveProps = {}): MoveResult {
  const propsRef = useRef(props);
  propsRef.current = props;
  const state = useRef<{
    didMove: boolean;
    lastPosition: { pageX: number; pageY: number } | null;
    id: number | null;
    target: Element | null;
  }>({ didMove: false, lastPosition: null, id: null, target: null });

  const { addGlobalListener, removeGlobalListener } = useGlobalListeners();

  const moveProps = useMemo(() => {
    const event = (
      type: MoveEvent['type'],
      pointerType: PointerType,
      originalEvent: Modifiers,
      deltaX = 0,
      deltaY = 0,
    ): MoveEvent => ({
      type,
      pointerType,
      target: state.current.target as Element,
      deltaX,
      deltaY,
      shiftKey: originalEvent.shiftKey,
      metaKey: originalEvent.metaKey,
      ctrlKey: originalEvent.ctrlKey,
      altKey: originalEvent.altKey,
    });

    const move = (
      originalEvent: Modifiers,
      pointerType: PointerType,
      deltaX: number,
      deltaY: number,
    ) => {
      if (deltaX === 0 && deltaY === 0) return;
      const { onMoveStart, onMove } = propsRef.current;
      if (!state.current.didMove) {
        state.current.didMove = true;
        onMoveStart?.(event('movestart', pointerType, originalEvent));
      }
      onMove?.(event('move', pointerType, originalEvent, deltaX, deltaY));
    };

    const end = (originalEvent: Modifiers, pointerType: PointerType) => {
      restoreTextSelection();
      if (state.current.didMove) {
        propsRef.current.onMoveEnd?.(event('moveend', pointerType, originalEvent));
      }
    };

    const start = (target: Element) => {
      disableTextSelection();
      state.current.didMove = false;
      state.current.target = target;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerId !== state.current.id) return;
      const pointerType = (e.pointerType || 'mouse') as PointerType;
      // Problems with PointerEvent#movementX/movementY:
      // 1. it is always 0 on macOS Safari.
      // 2. On Chrome Android, it's scaled by devicePixelRatio, but not on Chrome macOS
      move(
        e,
        pointerType,
        e.pageX - (state.current.lastPosition?.pageX ?? 0),
        e.pageY - (state.current.lastPosition?.pageY ?? 0),
      );
      state.current.lastPosition = { pageX: e.pageX, pageY: e.pageY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId !== state.current.id) return;
      const pointerType = (e.pointerType || 'mouse') as PointerType;
      end(e, pointerType);
      state.current.id = null;
      const ownerWindow = getOwnerWindow(getEventTarget(e));
      removeGlobalListener(ownerWindow, 'pointermove', onPointerMove, false);
      removeGlobalListener(ownerWindow, 'pointerup', onPointerUp, false);
      removeGlobalListener(ownerWindow, 'pointercancel', onPointerUp, false);
    };

    const triggerKeyboardMove = (
      e: TargetedKeyboardEvent<HTMLElement>,
      deltaX: number,
      deltaY: number,
    ) => {
      start(e.currentTarget);
      move(e, 'keyboard', deltaX, deltaY);
      end(e, 'keyboard');
    };

    const keyDeltas: Record<string, [number, number]> = {
      Left: [-1, 0],
      ArrowLeft: [-1, 0],
      Right: [1, 0],
      ArrowRight: [1, 0],
      Up: [0, -1],
      ArrowUp: [0, -1],
      Down: [0, 1],
      ArrowDown: [0, 1],
    };

    return {
      onPointerDown(e: TargetedPointerEvent<HTMLElement>) {
        if (propsRef.current.isDisabled) return;
        if (e.button === 0 && state.current.id == null) {
          start(e.currentTarget);
          e.stopPropagation();
          e.preventDefault();
          state.current.lastPosition = { pageX: e.pageX, pageY: e.pageY };
          state.current.id = e.pointerId;
          const ownerWindow = getOwnerWindow(getEventTarget(e));
          addGlobalListener(ownerWindow, 'pointermove', onPointerMove, false);
          addGlobalListener(ownerWindow, 'pointerup', onPointerUp, false);
          addGlobalListener(ownerWindow, 'pointercancel', onPointerUp, false);
        }
      },
      onKeyDown(e: TargetedKeyboardEvent<HTMLElement>) {
        if (propsRef.current.isDisabled) return;
        const delta = keyDeltas[e.key];
        if (!delta) return;
        e.preventDefault();
        e.stopPropagation();
        triggerKeyboardMove(e, delta[0], delta[1]);
      },
    } satisfies MoveResult['moveProps'];
  }, [addGlobalListener, removeGlobalListener]);

  return { moveProps };
}
