/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { cloneElement, createContext } from 'preact';
import type { ComponentChildren, Ref, VNode } from 'preact';
import { useContext, useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import type { JSX, RefObject } from '../preactTypes';
import { mergeProps } from '../utils/mergeProps';
import { mergeRefs } from '../utils/mergeRefs';
import { useObjectRef } from '../utils/useObjectRef';
import { focusSafely } from './focusSafely';
import { useFocus, type FocusEvents } from './useFocus';
import { useKeyboard, type KeyboardEvents } from './useKeyboard';

type FocusableDOMProps = Pick<
  JSX.HTMLAttributes<HTMLElement>,
  'onBlur' | 'onFocus' | 'onKeyDown' | 'onKeyUp' | 'tabIndex'
>;

export interface FocusableOptions extends FocusEvents, KeyboardEvents {
  /** Whether focus events are disabled; the element is also removed from the tab order. */
  isDisabled?: boolean;
  /** Whether the element should receive focus on render. */
  autoFocus?: boolean;
  /**
   * Whether to exclude the element from the sequential tab order. If true, the element will not
   * be focusable via the keyboard by tabbing. This should be avoided except in rare scenarios
   * where an alternative means of accessing the element or its functionality via the keyboard
   * is available.
   */
  excludeFromTabOrder?: boolean;
}

export interface FocusableAria {
  /** Props for the focusable element. */
  focusableProps: FocusableDOMProps;
}

export interface FocusableProviderProps extends JSX.HTMLAttributes<HTMLElement> {
  children?: ComponentChildren;
  /** Receives the focusable descendant's DOM element. */
  elementRef?: Ref<Element>;
}

interface FocusableContextValue extends Record<string, unknown> {
  ref?: RefObject<Element>;
}

export const FocusableContext = /* @__PURE__ */ createContext<FocusableContextValue | null>(null);

/**
 * Provides DOM props (e.g. tooltip trigger handlers) to the nearest focusable descendant, which
 * merges them into its own props via `useFocusable`.
 */
export function FocusableProvider({ children, elementRef, ...otherProps }: FocusableProviderProps) {
  const ref = useObjectRef<Element>(elementRef);
  const context = { ...(otherProps as Record<string, unknown>), ref };
  return <FocusableContext.Provider value={context}>{children}</FocusableContext.Provider>;
}

function useFocusableContext(ref: RefObject<Element> | undefined): Record<string, unknown> {
  const context = useContext(FocusableContext);
  useLayoutEffect(() => {
    if (context?.ref && ref) {
      context.ref.current = ref.current;
      return () => {
        if (context.ref) context.ref.current = null;
      };
    }
  });
  if (!context) return {};
  const { ref: _ref, ...otherProps } = context;
  return otherProps;
}

/** Makes an element focusable, handling disabled state, autofocus, and keyboard events. */
export function useFocusable(
  props: FocusableOptions = {},
  domRef?: RefObject<Element>,
): FocusableAria {
  const { focusProps } = useFocus(props);
  const { keyboardProps } = useKeyboard(props);
  const interactions = mergeProps<Record<string, unknown>>(focusProps, keyboardProps);
  const domProps = useFocusableContext(domRef);
  const interactionProps = props.isDisabled ? {} : domProps;
  const autoFocusRef = useRef(props.autoFocus);

  useEffect(() => {
    if (autoFocusRef.current && domRef?.current) {
      focusSafely(domRef.current as HTMLElement);
    }
    autoFocusRef.current = false;
  }, [domRef]);

  // Always set a tabIndex so that Safari allows focusing native buttons and inputs.
  let tabIndex: number | undefined = props.excludeFromTabOrder ? -1 : 0;
  if (props.isDisabled) tabIndex = undefined;

  return {
    focusableProps: mergeProps<Record<string, unknown>>(
      { ...interactions, tabIndex },
      interactionProps,
    ) as FocusableDOMProps,
  };
}

export interface FocusableProps extends FocusableOptions {
  /** A single native Preact element. */
  children: VNode<JSX.HTMLAttributes<HTMLElement>>;
  /** Preact-native ref seam; no forwardRef compatibility layer is installed. */
  elementRef?: Ref<HTMLElement>;
}

export type FocusableComponentProps = FocusableProps;

/** The child's ref: on `vnode.ref` in Preact 10, in props in Preact 11. */
export function childRef(
  child: VNode<JSX.HTMLAttributes<HTMLElement>>,
): Ref<HTMLElement> | undefined {
  return (child.ref ?? (child.props as { ref?: Ref<HTMLElement> }).ref ?? undefined) as
    | Ref<HTMLElement>
    | undefined;
}

/** Clones one native child and composes focus behavior into its existing props. */
export function Focusable({ children, elementRef, ...options }: FocusableProps) {
  const localRef = useRef<HTMLElement>(null);
  const { focusableProps } = useFocusable(options, localRef);
  const props = mergeProps<Record<string, unknown>>(
    focusableProps as Record<string, unknown>,
    children.props as unknown as Record<string, unknown>,
    // A disabled Focusable stays programmatically focusable but leaves the tab order.
    options.isDisabled ? { 'aria-disabled': true, tabIndex: -1 } : undefined,
  );

  return cloneElement(children, {
    ...props,
    ref: mergeRefs(childRef(children), elementRef, localRef),
  });
}
