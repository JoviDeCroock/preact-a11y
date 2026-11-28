/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

// Handlers read the latest props through a ref and intentionally reuse the prop names.
/* oxlint-disable no-shadow */

// Portions of the code in this file are based on code from react.
// Original licensing for the following can be found in the
// NOTICE file in the root directory of this source tree.
// See https://github.com/facebook/react/tree/cc7c1aece46a6b69b41958d731e0fd27c94bfc6c/packages/react-interactions

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { JSX, TargetedPointerEvent } from '../preactTypes';
import type { PointerType } from '../types';
import { getEventTarget, getOwnerDocument, nodeContains } from '../utils/domHelpers';
import { useGlobalListeners } from '../utils/useGlobalListeners';

export interface HoverEvent {
  /** The type of hover event being fired. */
  type: 'hoverstart' | 'hoverend';
  /** The pointer type that triggered the hover event. At runtime, this is `mouse` or `pen`. */
  pointerType: PointerType;
  /** The target element of the hover event. */
  target: Element;
}

export interface HoverEvents {
  /** Handler that is called when a hover interaction starts. */
  onHoverStart?: (event: HoverEvent) => void;
  /** Handler that is called when a hover interaction ends. */
  onHoverEnd?: (event: HoverEvent) => void;
  /** Handler that is called when the hover state changes. */
  onHoverChange?: (isHovering: boolean) => void;
}

export interface HoverProps extends HoverEvents {
  /** Whether the hover events should be disabled. */
  isDisabled?: boolean;
}

export interface HoverResult {
  /** Props to spread on the target element. */
  hoverProps: Pick<JSX.HTMLAttributes<HTMLElement>, 'onpointerenter' | 'onpointerleave'>;
  isHovered: boolean;
}

// iOS fires onPointerEnter twice: once with pointerType="touch" and again with
// pointerType="mouse". We want to ignore these emulated events so they do not trigger hover
// behavior. See https://bugs.webkit.org/show_bug.cgi?id=214609.
let globalIgnoreEmulatedMouseEvents = false;
let globalIgnoreEmulatedMouseEventsTimeout: ReturnType<typeof setTimeout> | null = null;
let hoverCount = 0;

function setGlobalIgnoreEmulatedMouseEvents() {
  globalIgnoreEmulatedMouseEvents = true;
  // Clear globalIgnoreEmulatedMouseEvents after a short timeout. iOS fires onPointerEnter with
  // pointerType="mouse" immediately after onPointerUp and before onFocus. On other devices that
  // don't have this quirk, we don't want to ignore a mouse hover sometime in the distant future
  // because a user previously touched the element.
  if (globalIgnoreEmulatedMouseEventsTimeout != null) {
    clearTimeout(globalIgnoreEmulatedMouseEventsTimeout);
  }
  globalIgnoreEmulatedMouseEventsTimeout = setTimeout(() => {
    globalIgnoreEmulatedMouseEvents = false;
    globalIgnoreEmulatedMouseEventsTimeout = null;
  }, 500);
}

function handleGlobalPointerEvent(event: PointerEvent) {
  if (event.pointerType === 'touch') setGlobalIgnoreEmulatedMouseEvents();
}

function setupGlobalTouchEvents() {
  if (typeof document === 'undefined') return;
  if (hoverCount === 0) document.addEventListener('pointerup', handleGlobalPointerEvent);
  hoverCount++;
  return () => {
    hoverCount--;
    if (hoverCount > 0) return;
    document.removeEventListener('pointerup', handleGlobalPointerEvent);
  };
}

interface HoverState {
  isHovered: boolean;
  pointerType: string;
  target: Element | null;
}

/**
 * Handles pointer hover interactions for an element. Normalizes behavior across browsers and
 * platforms, and ignores emulated mouse events on touch devices.
 */
export function useHover(props: HoverProps = {}): HoverResult {
  const { isDisabled } = props;
  const [isHovered, setHovered] = useState(false);
  const state = useRef<HoverState>({ isHovered: false, pointerType: '', target: null }).current;
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(setupGlobalTouchEvents, []);
  const { addGlobalListener, removeAllGlobalListeners } = useGlobalListeners();

  const { hoverProps, triggerHoverEnd } = useMemo(() => {
    const triggerHoverEnd = (pointerType: string) => {
      const target = state.target;
      if (pointerType === 'touch' || !state.isHovered || !target) return;

      state.pointerType = '';
      state.target = null;
      state.isHovered = false;
      removeAllGlobalListeners();

      propsRef.current.onHoverEnd?.({
        type: 'hoverend',
        target,
        pointerType: pointerType as PointerType,
      });
      propsRef.current.onHoverChange?.(false);
      setHovered(false);
    };

    const triggerHoverStart = (event: TargetedPointerEvent<HTMLElement>, pointerType: string) => {
      if (
        propsRef.current.isDisabled ||
        pointerType === 'touch' ||
        state.isHovered ||
        !nodeContains(event.currentTarget, getEventTarget(event))
      ) {
        return;
      }

      state.pointerType = pointerType;
      state.isHovered = true;
      const target = event.currentTarget;
      state.target = target;

      // When an element that is hovered over is removed, no pointerleave event is fired by the
      // browser, even though the originally hovered target may have shrunk in size so it is no
      // longer hovered. However, a pointerover event will be fired on the new target the mouse
      // is over. In Chrome this happens immediately. In Safari and Firefox, it happens upon
      // moving the mouse one pixel.
      addGlobalListener(
        getOwnerDocument(getEventTarget(event)),
        'pointerover',
        (overEvent: PointerEvent) => {
          if (
            state.isHovered &&
            state.target &&
            !nodeContains(state.target, getEventTarget(overEvent))
          ) {
            triggerHoverEnd(overEvent.pointerType);
          }
        },
        { capture: true },
      );

      propsRef.current.onHoverStart?.({
        type: 'hoverstart',
        target,
        pointerType: pointerType as PointerType,
      });
      propsRef.current.onHoverChange?.(true);
      setHovered(true);
    };

    const hoverProps: HoverResult['hoverProps'] = {
      onpointerenter(event: TargetedPointerEvent<HTMLElement>) {
        if (globalIgnoreEmulatedMouseEvents && event.pointerType === 'mouse') return;
        triggerHoverStart(event, event.pointerType || 'mouse');
      },
      onpointerleave(event: TargetedPointerEvent<HTMLElement>) {
        if (
          !propsRef.current.isDisabled &&
          nodeContains(event.currentTarget, getEventTarget(event))
        ) {
          triggerHoverEnd(event.pointerType || 'mouse');
        }
      },
    };

    return { hoverProps, triggerHoverEnd };
  }, [state, addGlobalListener, removeAllGlobalListeners]);

  useEffect(() => {
    // Call the triggerHoverEnd as soon as isDisabled changes to true. Safe to call
    // triggerHoverEnd, it will early return if not in hover state.
    if (isDisabled) triggerHoverEnd(state.pointerType);
  }, [isDisabled, triggerHoverEnd, state]);

  return { hoverProps, isHovered };
}
