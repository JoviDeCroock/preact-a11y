/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { useCallback, useRef } from 'preact/hooks';

/**
 * Returns a stable function that always calls the latest `fn`. The ref is updated during render
 * so handlers registered on the document between renders never observe stale props.
 */
export function useEffectEvent<T extends (...args: any[]) => any>(fn?: T): T {
  const ref = useRef<T | undefined>(fn);
  ref.current = fn;
  return useCallback(((...args: Parameters<T>) => ref.current?.(...args)) as T, []);
}
