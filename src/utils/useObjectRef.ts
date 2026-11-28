/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { Ref } from 'preact';
import { useCallback, useMemo, useRef } from 'preact/hooks';
import type { RefObject } from '../preactTypes';

/**
 * Returns an object ref that also updates the given callback or object ref. The current value is
 * preserved when the forwarded ref changes, and callback ref cleanups are honored.
 */
export function useObjectRef<T>(ref?: Ref<T> | null): RefObject<T> {
  const objRef = useRef<T | null>(null);
  const cleanupRef = useRef<(() => void) | void>(undefined);

  const refEffect = useCallback(
    (instance: T | null) => {
      if (typeof ref === 'function') {
        const refCallback = ref as (value: T | null) => (() => void) | void;
        const refCleanup = refCallback(instance);
        return () => {
          if (typeof refCleanup === 'function') refCleanup();
          else refCallback(null);
        };
      }
      if (ref) {
        ref.current = instance;
        return () => {
          ref.current = null;
        };
      }
    },
    [ref],
  );

  return useMemo(
    () => ({
      get current() {
        return objRef.current;
      },
      set current(value: T | null) {
        objRef.current = value;
        if (cleanupRef.current) {
          cleanupRef.current();
          cleanupRef.current = undefined;
        }
        if (value != null) cleanupRef.current = refEffect(value);
      },
    }),
    [refEffect],
  );
}
