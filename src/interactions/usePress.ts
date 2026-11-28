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

import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type {
  JSX,
  RefObject,
  TargetedDragEvent,
  TargetedKeyboardEvent,
  TargetedMouseEvent,
  TargetedPointerEvent,
} from '../preactTypes';
import type { PointerType, PressEvent as IPressEvent, PressProps } from '../types';
import {
  getEventTarget,
  getOwnerDocument,
  getOwnerWindow,
  nodeContains,
} from '../utils/domHelpers';
import { focusWithoutScrolling } from '../utils/focusWithoutScrolling';
import { isVirtualClick, isVirtualPointerEvent } from '../utils/isVirtualEvent';
import { mergeProps } from '../utils/mergeProps';
import { openLink } from '../utils/openLink';
import { isMac } from '../utils/platform';
import { useGlobalListeners } from '../utils/useGlobalListeners';
import { PressResponderContext } from './context';
import { preventFocus } from './preventFocus';
import { disableTextSelection, restoreTextSelection } from './textSelection';

export type { PressProps } from '../types';

export interface PressHookProps extends PressProps {
  /** A ref to the target element. */
  ref?: RefObject<Element>;
}

type PressDOMProps = Pick<
  JSX.HTMLAttributes<HTMLElement>,
  | 'onClick'
  | 'onDragStart'
  | 'onKeyDown'
  | 'onMouseDown'
  | 'onPointerDown'
  | 'onPointerUp'
  | 'onpointerenter'
  | 'onpointerleave'
>;

export interface PressResult {
  /** Whether the target is currently pressed. */
  isPressed: boolean;
  /** Props to spread on the target element. */
  pressProps: PressDOMProps;
}

interface PressState {
  isPressed: boolean;
  ignoreEmulatedMouseEvents: boolean;
  didFirePressStart: boolean;
  isTriggeringEvent: boolean;
  activePointerId: number | null;
  target: HTMLElement | null;
  isOverTarget: boolean;
  pointerType: PointerType | null;
  metaKeyEvents?: Map<string, KeyboardEvent>;
  disposables: Array<() => void>;
  defaultKeyboardClickEvent: KeyboardEvent | null;
}

interface EventBase {
  currentTarget: EventTarget | null;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  clientX?: number;
  clientY?: number;
  key?: string;
  preventDefault?: () => void;
}

class PressEvent implements IPressEvent {
  type: IPressEvent['type'];
  pointerType: PointerType;
  target: Element;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  x: number;
  y: number;
  key: string | undefined;
  #shouldStopPropagation = true;
  #originalEvent: EventBase;

  constructor(type: IPressEvent['type'], pointerType: PointerType, originalEvent: EventBase) {
    const currentTarget = originalEvent.currentTarget as Element | null;
    const rect = currentTarget?.getBoundingClientRect?.();
    let x = 0;
    let y = 0;
    if (rect) {
      if (originalEvent.clientX != null && originalEvent.clientY != null) {
        x = originalEvent.clientX - rect.left;
        y = originalEvent.clientY - rect.top;
      } else {
        x = rect.width / 2;
        y = rect.height / 2;
      }
    }
    this.type = type;
    this.pointerType = pointerType;
    this.target = currentTarget as Element;
    this.shiftKey = originalEvent.shiftKey;
    this.metaKey = originalEvent.metaKey;
    this.ctrlKey = originalEvent.ctrlKey;
    this.altKey = originalEvent.altKey;
    this.x = x;
    this.y = y;
    this.key = originalEvent.key;
    this.#originalEvent = originalEvent;
  }

  continuePropagation() {
    this.#shouldStopPropagation = false;
  }

  preventDefault() {
    this.#originalEvent.preventDefault?.();
  }

  get shouldStopPropagation() {
    return this.#shouldStopPropagation;
  }
}

const LINK_CLICKED = Symbol('linkClicked');

type LinkClickedEvent = KeyboardEvent & { [LINK_CLICKED]?: boolean };

function usePressResponderContext(props: PressHookProps): PressHookProps {
  // Consume context from <PressResponder> and merge with props.
  const context = useContext(PressResponderContext);
  if (context) {
    const { register, ref: _ref, ...contextProps } = context;
    props = mergeProps<Record<string, unknown>>(
      contextProps as Record<string, unknown>,
      props as Record<string, unknown>,
    ) as PressHookProps;
    register();
  }

  const ref = props.ref;
  useLayoutEffect(() => {
    if (context?.ref && ref) {
      context.ref.current = ref.current;
      return () => {
        if (context.ref) context.ref.current = null;
      };
    }
  });

  return props;
}

/**
 * Handles press interactions across mouse, touch, keyboard, and screen readers. It normalizes
 * behavior across browsers and platforms, and handles many nuances of dealing with pointer and
 * keyboard events.
 */
export function usePress(hookProps: PressHookProps = {}): PressResult {
  const props = usePressResponderContext(hookProps);
  const { isPressed: isPressedProp, isDisabled } = props;
  const [isPressed, setPressed] = useState(false);
  const propsRef = useRef(props);
  propsRef.current = props;

  const stateRef = useRef<PressState>({
    isPressed: false,
    ignoreEmulatedMouseEvents: false,
    didFirePressStart: false,
    isTriggeringEvent: false,
    activePointerId: null,
    target: null,
    isOverTarget: false,
    pointerType: null,
    disposables: [],
    defaultKeyboardClickEvent: null,
  });

  const { addGlobalListener, removeAllGlobalListeners } = useGlobalListeners();

  const actions = useMemo(() => {
    const state = stateRef.current;

    const triggerPressStart = (originalEvent: EventBase, pointerType: PointerType) => {
      const { isDisabled, onPressStart, onPressChange } = propsRef.current;
      if (isDisabled || state.didFirePressStart) return false;

      let shouldStopPropagation = true;
      state.isTriggeringEvent = true;
      if (onPressStart) {
        const event = new PressEvent('pressstart', pointerType, originalEvent);
        onPressStart(event);
        shouldStopPropagation = event.shouldStopPropagation;
      }
      onPressChange?.(true);
      state.isTriggeringEvent = false;
      state.didFirePressStart = true;
      setPressed(true);
      return shouldStopPropagation;
    };

    const triggerPressEnd = (
      originalEvent: EventBase,
      pointerType: PointerType,
      wasPressed = true,
    ) => {
      const { isDisabled, onPressEnd, onPressChange, onPress } = propsRef.current;
      if (!state.didFirePressStart) return false;

      state.didFirePressStart = false;
      state.isTriggeringEvent = true;

      let shouldStopPropagation = true;
      if (onPressEnd) {
        const event = new PressEvent('pressend', pointerType, originalEvent);
        onPressEnd(event);
        shouldStopPropagation = event.shouldStopPropagation;
      }
      onPressChange?.(false);
      setPressed(false);

      if (onPress && wasPressed && !isDisabled) {
        const event = new PressEvent('press', pointerType, originalEvent);
        onPress(event);
        shouldStopPropagation &&= event.shouldStopPropagation;
      }

      state.isTriggeringEvent = false;
      return shouldStopPropagation;
    };

    const triggerPressUp = (originalEvent: EventBase, pointerType: PointerType) => {
      const { isDisabled, onPressUp } = propsRef.current;
      if (isDisabled) return false;
      if (onPressUp) {
        state.isTriggeringEvent = true;
        const event = new PressEvent('pressup', pointerType, originalEvent);
        onPressUp(event);
        state.isTriggeringEvent = false;
        return event.shouldStopPropagation;
      }
      return true;
    };

    const cancel = (event: EventBase) => {
      if (state.isPressed && state.target) {
        if (state.didFirePressStart && state.pointerType != null) {
          triggerPressEnd(createEvent(state.target, event), state.pointerType, false);
        }
        state.isPressed = false;
        state.isOverTarget = false;
        state.activePointerId = null;
        state.pointerType = null;
        removeAllGlobalListeners();
        if (!propsRef.current.allowTextSelectionOnPress) restoreTextSelection(state.target);
        for (const dispose of state.disposables) dispose();
        state.disposables = [];
      }
    };

    const cancelOnPointerExit = (event: EventBase) => {
      if (propsRef.current.shouldCancelOnPointerExit) cancel(event);
    };

    const triggerClick = (event: TargetedMouseEvent<Element>) => {
      const { isDisabled, onClick } = propsRef.current;
      if (isDisabled) return;
      onClick?.(event);
    };

    const triggerSyntheticClick = (event: KeyboardEvent | PointerEvent, target: Element) => {
      const { isDisabled, onClick } = propsRef.current;
      if (isDisabled || !onClick) return;
      // Some third-party libraries pass in onClick instead of onPress. Create a fake mouse event
      // and trigger onClick as well. This matches the browser's native activation behavior for
      // certain elements (e.g. button).
      // https://html.spec.whatwg.org/#activation
      // https://html.spec.whatwg.org/#fire-a-synthetic-pointer-event
      const click = new MouseEvent('click', event);
      Object.defineProperty(click, 'target', { value: target });
      Object.defineProperty(click, 'currentTarget', { value: target });
      onClick(click as unknown as TargetedMouseEvent<Element>);
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (state.isPressed && state.target && isValidKeyboardEvent(event, state.target)) {
        if (shouldPreventDefaultKeyboard(getEventTarget(event), event)) event.preventDefault();

        const target = getEventTarget(event);
        const wasPressed = nodeContains(state.target, target);

        // Space performs the element's activation behavior on key up. This listener is capturing,
        // so another handler may still prevent the default behavior. Store the event and read
        // defaultPrevented later, once it has finished propagating. Only store it if the key
        // was released on the pressed target, where the browser can fire its click.
        state.defaultKeyboardClickEvent = event.key !== 'Enter' && wasPressed ? event : null;

        triggerPressEnd(createEvent(state.target, event), 'keyboard', wasPressed);
        if (wasPressed) triggerSyntheticClick(event, state.target);
        removeAllGlobalListeners();

        // If a link was triggered with a key other than Enter, open the URL ourselves.
        // This means the link has a role override, and the default browser behavior
        // only applies when using the Enter key.
        if (
          event.key !== 'Enter' &&
          isHTMLAnchorLink(state.target) &&
          nodeContains(state.target, target) &&
          !(event as LinkClickedEvent)[LINK_CLICKED]
        ) {
          // Store a hidden property on the event so we only trigger link click once,
          // even if there are multiple usePress instances attached to the element.
          (event as LinkClickedEvent)[LINK_CLICKED] = true;
          openLink(state.target, event, false);
        }

        state.isPressed = false;
        state.metaKeyEvents?.delete(event.key);
      } else if (event.key === 'Meta' && state.metaKeyEvents?.size) {
        // If we recorded keydown events that occurred while the Meta key was pressed,
        // and those haven't received keyup events already, fire keyup events ourselves.
        // See comment in onKeyDown for more info about the macOS bug causing this.
        const events = state.metaKeyEvents;
        state.metaKeyEvents = undefined;
        for (const recorded of events.values()) {
          state.target?.dispatchEvent(new KeyboardEvent('keyup', recorded));
        }
      }
    };

    const onPointerUp = (event: PointerEvent) => {
      if (
        event.pointerId === state.activePointerId &&
        state.isPressed &&
        event.button === 0 &&
        state.target
      ) {
        if (nodeContains(state.target, getEventTarget(event)) && state.pointerType != null) {
          // Wait for onClick to fire onPress. This avoids browser issues when the DOM
          // is mutated between onPointerUp and onClick, and is more compatible with third party
          // libraries. https://github.com/adobe/react-spectrum/issues/1513
          // However, iOS and Android do not focus or fire onClick after a long press.
          // We work around this by triggering a click ourselves after a timeout.
          // This timeout is canceled during the click event in case the real one fires first.
          // The timeout must be at least 32ms, because Safari on iOS delays the click event on
          // non-form elements without certain ARIA roles (for hover emulation).
          let clicked = false;
          const timeout = setTimeout(() => {
            if (state.isPressed && state.target instanceof HTMLElement) {
              if (clicked) {
                cancel(event);
              } else {
                focusWithoutScrolling(state.target);
                state.target.click();
              }
            }
          }, 80);
          // Use a capturing listener to track if a click occurred.
          // If stopPropagation is called it may never reach our handler.
          addGlobalListener(
            event.currentTarget as EventTarget,
            'click',
            () => {
              clicked = true;
            },
            true,
          );
          state.disposables.push(() => clearTimeout(timeout));
        } else {
          cancel(event);
        }

        // Ignore subsequent onPointerLeave event before onClick on touch devices.
        state.isOverTarget = false;
      }
    };

    const onPointerCancel = (event: PointerEvent) => {
      cancel(event);
    };

    const pressProps: PressDOMProps = {
      onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
        const currentTarget = event.currentTarget;
        if (
          isValidKeyboardEvent(event, currentTarget) &&
          nodeContains(currentTarget, getEventTarget(event))
        ) {
          // If the key's default behavior is allowed, the browser performs the element's
          // activation behavior and fires its own click event. Enter does this on key down;
          // Space does it on key up (see onKeyUp).
          state.defaultKeyboardClickEvent =
            event.key === 'Enter' ? (event as unknown as KeyboardEvent) : null;

          if (shouldPreventDefaultKeyboard(getEventTarget(event), event)) event.preventDefault();

          // If the event is repeating, it may have started on a different element
          // after which focus moved to the current element. Ignore these events and
          // only handle the first key down event.
          let shouldStopPropagation = true;
          if (!state.isPressed && !event.repeat) {
            state.target = currentTarget;
            state.isPressed = true;
            state.pointerType = 'keyboard';
            shouldStopPropagation = triggerPressStart(event, 'keyboard');
          }

          // Focus may move before the key up event, so register the event on the document
          // instead of the same element where the key down event occurred. Make it capturing so
          // that it will trigger before stopPropagation from useKeyboard on a child element may
          // happen and thus we can still call triggerPress for the parent element.
          const originalTarget = currentTarget;
          const pressUp = (upEvent: KeyboardEvent) => {
            if (
              isValidKeyboardEvent(upEvent, originalTarget) &&
              !upEvent.repeat &&
              nodeContains(originalTarget, getEventTarget(upEvent)) &&
              state.target
            ) {
              triggerPressUp(createEvent(state.target, upEvent), 'keyboard');
            }
          };

          addGlobalListener(
            getOwnerDocument(currentTarget),
            'keyup',
            (upEvent: KeyboardEvent) => {
              pressUp(upEvent);
              onKeyUp(upEvent);
            },
            true,
          );

          if (shouldStopPropagation) event.stopPropagation();

          // Keep track of the keydown events that occur while the Meta (e.g. Command) key is held.
          // macOS has a bug where keyup events are not fired while the Meta key is down.
          // When the Meta key itself is released we will get an event for that, and we'll act as
          // if all of these other keys were released as well.
          // https://bugs.chromium.org/p/chromium/issues/detail?id=1393524
          // https://bugs.webkit.org/show_bug.cgi?id=55291
          // https://bugzilla.mozilla.org/show_bug.cgi?id=1299553
          if (event.metaKey && isMac()) {
            state.metaKeyEvents?.set(event.key, event as unknown as KeyboardEvent);
          }
        } else if (event.key === 'Meta') {
          state.metaKeyEvents = new Map();
        }
      },

      onClick(event: TargetedMouseEvent<HTMLElement>) {
        if (!nodeContains(event.currentTarget, getEventTarget(event))) return;

        if (event.button === 0 && !state.isTriggeringEvent && !openLink.isOpening) {
          let shouldStopPropagation = true;
          if (propsRef.current.isDisabled) event.preventDefault();

          // A click fired by the browser as a key's default behavior is indistinguishable from a
          // virtual click, so skip the virtual handling below. It only occurs if nothing
          // prevented the key event's default behavior, and unlike element.click() it is always
          // trusted.
          const isDefaultKeyboardClick =
            event.isTrusted && state.defaultKeyboardClickEvent?.defaultPrevented === false;

          // If triggered from a screen reader or by using element.click(),
          // trigger as if it were a keyboard click.
          if (
            !state.ignoreEmulatedMouseEvents &&
            !isDefaultKeyboardClick &&
            !state.isPressed &&
            (state.pointerType === 'virtual' || isVirtualClick(event as unknown as MouseEvent))
          ) {
            const stopPressStart = triggerPressStart(event, 'virtual');
            const stopPressUp = triggerPressUp(event, 'virtual');
            const stopPressEnd = triggerPressEnd(event, 'virtual');
            triggerClick(event);
            shouldStopPropagation = stopPressStart && stopPressUp && stopPressEnd;
          } else if (state.isPressed && state.pointerType !== 'keyboard') {
            const pointerType =
              state.pointerType ||
              ((event as unknown as PointerEvent).pointerType as PointerType) ||
              'virtual';
            const stopPressUp = triggerPressUp(
              createEvent(event.currentTarget, event),
              pointerType,
            );
            const stopPressEnd = triggerPressEnd(
              createEvent(event.currentTarget, event),
              pointerType,
              true,
            );
            shouldStopPropagation = stopPressUp && stopPressEnd;
            state.isOverTarget = false;
            triggerClick(event);
            cancel(event);
          }

          state.ignoreEmulatedMouseEvents = false;
          state.defaultKeyboardClickEvent = null;
          if (shouldStopPropagation) event.stopPropagation();
        }
      },

      onPointerDown(event: TargetedPointerEvent<HTMLElement>) {
        // Only handle left clicks, and ignore events that bubbled through portals.
        if (event.button !== 0 || !nodeContains(event.currentTarget, getEventTarget(event))) {
          return;
        }

        // iOS safari fires pointer events from VoiceOver with incorrect coordinates/target.
        // Ignore and let the onClick handler take care of it instead.
        // https://bugs.webkit.org/show_bug.cgi?id=222627
        // https://bugs.webkit.org/show_bug.cgi?id=223202
        if (isVirtualPointerEvent(event as unknown as PointerEvent)) {
          state.pointerType = 'virtual';
          return;
        }

        state.pointerType = toPointerType(event.pointerType);

        let shouldStopPropagation = true;
        if (!state.isPressed) {
          state.isPressed = true;
          state.isOverTarget = true;
          state.activePointerId = event.pointerId;
          state.target = event.currentTarget;

          if (!propsRef.current.allowTextSelectionOnPress) disableTextSelection(state.target);

          shouldStopPropagation = triggerPressStart(event, state.pointerType);

          // Release pointer capture so that touch interactions can leave the original target.
          // This enables onPointerLeave and onPointerEnter to fire.
          const target = getEventTarget<Element>(event);
          if (typeof target.releasePointerCapture === 'function') {
            if (typeof target.hasPointerCapture === 'function') {
              if (target.hasPointerCapture(event.pointerId)) {
                target.releasePointerCapture(event.pointerId);
              }
            } else {
              target.releasePointerCapture(event.pointerId);
            }
          }

          const doc = getOwnerDocument(event.currentTarget);
          addGlobalListener(doc, 'pointerup', onPointerUp, false);
          addGlobalListener(doc, 'pointercancel', onPointerCancel, false);
        }

        if (shouldStopPropagation) event.stopPropagation();
      },

      onMouseDown(event: TargetedMouseEvent<HTMLElement>) {
        if (!nodeContains(event.currentTarget, getEventTarget(event))) return;

        if (event.button === 0) {
          if (propsRef.current.preventFocusOnPress) {
            const dispose = preventFocus(event.target as Element);
            if (dispose) state.disposables.push(dispose);
          }
          event.stopPropagation();
        }
      },

      onPointerUp(event: TargetedPointerEvent<HTMLElement>) {
        // iOS fires pointerup with zero width and height, so check the pointerType recorded
        // during pointerdown.
        if (
          !nodeContains(event.currentTarget, getEventTarget(event)) ||
          state.pointerType === 'virtual'
        ) {
          return;
        }

        // Only handle left clicks. If isPressed is true, delay until onClick.
        if (event.button === 0 && !state.isPressed) {
          triggerPressUp(event, state.pointerType || toPointerType(event.pointerType));
        }
      },

      onpointerenter(event: TargetedPointerEvent<HTMLElement>) {
        if (
          event.pointerId === state.activePointerId &&
          state.target &&
          !state.isOverTarget &&
          state.pointerType != null
        ) {
          state.isOverTarget = true;
          triggerPressStart(createEvent(state.target, event), state.pointerType);
        }
      },

      onpointerleave(event: TargetedPointerEvent<HTMLElement>) {
        if (
          event.pointerId === state.activePointerId &&
          state.target &&
          state.isOverTarget &&
          state.pointerType != null
        ) {
          state.isOverTarget = false;
          triggerPressEnd(createEvent(state.target, event), state.pointerType, false);
          cancelOnPointerExit(event);
        }
      },

      onDragStart(event: TargetedDragEvent<HTMLElement>) {
        if (!nodeContains(event.currentTarget, getEventTarget(event))) return;
        // Safari does not call onPointerCancel when a drag starts, whereas Chrome and Firefox do.
        cancel(event);
      },
    };

    return { pressProps, cancel };
  }, [addGlobalListener, removeAllGlobalListeners]);

  // Cancel an active press when the target becomes disabled.
  useEffect(() => {
    const state = stateRef.current;
    if (isDisabled && state.isPressed) {
      actions.cancel({
        currentTarget: state.target,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
      });
    }
  }, [isDisabled, actions]);

  // Remove user-select: none in case the component unmounts immediately after pressStart.
  useEffect(() => {
    const state = stateRef.current;
    return () => {
      if (!propsRef.current.allowTextSelectionOnPress) {
        restoreTextSelection(state.target ?? undefined);
      }
      for (const dispose of state.disposables) dispose();
      state.disposables = [];
    };
  }, []);

  return {
    isPressed: isPressedProp || isPressed,
    pressProps: actions.pressProps,
  };
}

function toPointerType(pointerType: string | undefined): PointerType {
  return (pointerType || 'mouse') as PointerType;
}

function isHTMLAnchorLink(target: Element): target is HTMLAnchorElement {
  return target.tagName === 'A' && target.hasAttribute('href');
}

function isValidKeyboardEvent(
  event: Pick<KeyboardEvent, 'key' | 'code'>,
  currentTarget: Element,
): boolean {
  const { key, code } = event;
  const element = currentTarget as HTMLElement;
  const view = getOwnerWindow(element);
  const role = element.getAttribute('role');
  // Accessibility for keyboards. Space and Enter only.
  // "Spacebar" is for IE 11
  return (
    (key === 'Enter' || key === ' ' || key === 'Spacebar' || code === 'Space') &&
    !(
      (element instanceof view.HTMLInputElement && !isValidInputKey(element, key)) ||
      element instanceof view.HTMLTextAreaElement ||
      element.isContentEditable
    ) &&
    // Links should only trigger with Enter key
    !((role === 'link' || (!role && isHTMLAnchorLink(element))) && key !== 'Enter')
  );
}

function createEvent(target: EventTarget | null, event: EventBase): EventBase {
  return {
    currentTarget: target,
    shiftKey: event.shiftKey,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    altKey: event.altKey,
    clientX: event.clientX,
    clientY: event.clientY,
    key: event.key,
    preventDefault: event.preventDefault?.bind(event),
  };
}

function shouldPreventDefaultUp(target: Element) {
  if (target instanceof HTMLInputElement) return false;
  if (target instanceof HTMLButtonElement)
    return target.type !== 'submit' && target.type !== 'reset';
  if (isHTMLAnchorLink(target)) return false;
  return true;
}

function shouldPreventDefaultKeyboard(
  target: Element,
  event: Pick<KeyboardEvent, 'key' | 'ctrlKey'>,
) {
  const { key } = event;
  // Don't prevent the contextmenu shortcut (Control + Enter) on mac.
  if (isMac() && key === 'Enter' && event.ctrlKey) return false;

  if (target instanceof HTMLInputElement) {
    // Enter on a checkbox or radio should do an implicit form submission, but not toggle it.
    if (key === 'Enter' && (target.type === 'checkbox' || target.type === 'radio')) return false;
    return !isValidInputKey(target, key);
  }

  return shouldPreventDefaultUp(target);
}

const nonTextInputTypes = /* @__PURE__ */ new Set([
  'checkbox',
  'radio',
  'range',
  'color',
  'file',
  'image',
  'button',
  'submit',
  'reset',
]);

function isValidInputKey(target: HTMLInputElement, key: string) {
  // Only space should toggle checkboxes and radios, not enter.
  return target.type === 'checkbox' || target.type === 'radio'
    ? key === ' '
    : nonTextInputTypes.has(target.type);
}
