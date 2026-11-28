/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { ComponentChildren, Ref } from 'preact';
import { useContext, useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import type { PressProps } from '../types';
import { mergeProps } from '../utils/mergeProps';
import { useObjectRef } from '../utils/useObjectRef';
import { PressResponderContext, type PressResponderContextValue } from './context';

export interface PressResponderProps extends PressProps {
  children: ComponentChildren;
  /** Receives the DOM element of the pressable descendant. */
  elementRef?: Ref<Element>;
}

/**
 * Provides press props to the nearest pressable descendant (any component calling `usePress`),
 * merged with that descendant's own props. Used to make composed triggers pressable without the
 * trigger knowing about them.
 */
export function PressResponder({ children, elementRef, ...props }: PressResponderProps) {
  const isRegistered = useRef(false);
  const prevContext = useContext(PressResponderContext);
  const ref = useObjectRef<Element>(elementRef ?? prevContext?.ref);
  const context = mergeProps<Record<string, unknown>>(
    (prevContext ?? {}) as unknown as Record<string, unknown>,
    {
      ...props,
      register() {
        isRegistered.current = true;
        prevContext?.register();
      },
    } as Record<string, unknown>,
  ) as unknown as PressResponderContextValue;
  context.ref = ref;

  useLayoutEffect(() => {
    if (prevContext?.ref && prevContext.ref !== ref) prevContext.ref.current = ref.current;
  });

  useEffect(() => {
    if (!isRegistered.current) {
      console.warn(
        'A PressResponder was rendered without a pressable child. ' +
          'Either call the usePress hook, or wrap your DOM node with <Pressable> component.',
      );
      // Only warn once.
      isRegistered.current = true;
    }
  }, []);

  return (
    <PressResponderContext.Provider value={context}>{children}</PressResponderContext.Provider>
  );
}

/** Stops press props from an outer `PressResponder` from reaching pressable descendants. */
export function ClearPressResponder({ children }: { children: ComponentChildren }) {
  const context = useMemo<PressResponderContextValue>(() => ({ register() {} }), []);
  return (
    <PressResponderContext.Provider value={context}>{children}</PressResponderContext.Provider>
  );
}
