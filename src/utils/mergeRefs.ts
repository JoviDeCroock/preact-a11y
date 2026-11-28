/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { Ref } from 'preact';

type RefCleanup = () => void;

function setRef<T>(ref: Ref<T> | undefined | null, value: T | null): RefCleanup | void {
  if (typeof ref === 'function') return (ref as (value: T | null) => RefCleanup | void)(value);
  if (ref) ref.current = value;
}

/**
 * Combines refs into one callback ref. Callback refs that return a cleanup function (supported
 * by Preact 10.23+ and Preact 11) have that cleanup called instead of being called with `null`.
 */
export function mergeRefs<T>(
  ...refs: Array<Ref<T> | undefined | null>
): (value: T | null) => RefCleanup | void {
  return (value: T | null) => {
    let hasCleanup = false;
    const cleanups = refs.map((ref) => {
      const cleanup = setRef(ref, value);
      if (typeof cleanup === 'function') hasCleanup = true;
      return cleanup;
    });

    if (hasCleanup) {
      return () => {
        cleanups.forEach((cleanup, index) => {
          if (typeof cleanup === 'function') cleanup();
          else setRef(refs[index], null);
        });
      };
    }
  };
}
