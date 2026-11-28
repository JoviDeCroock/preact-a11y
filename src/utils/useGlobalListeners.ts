/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { useCallback, useEffect, useRef } from 'preact/hooks';

type Listener = (event: any) => void;

interface GlobalListener {
  type: string;
  eventTarget: EventTarget;
  fn: Listener;
  options?: boolean | AddEventListenerOptions;
}

export interface GlobalListeners {
  addGlobalListener(
    eventTarget: EventTarget,
    type: string,
    listener: Listener,
    options?: boolean | AddEventListenerOptions,
  ): void;
  removeGlobalListener(
    eventTarget: EventTarget,
    type: string,
    listener: Listener,
    options?: boolean | EventListenerOptions,
  ): void;
  removeAllGlobalListeners(): void;
}

/** Tracks document/window listeners so they are removed together and on unmount. */
export function useGlobalListeners(): GlobalListeners {
  const globalListeners = useRef(new Map<Listener, GlobalListener>());
  const addGlobalListener = useCallback<GlobalListeners['addGlobalListener']>(
    (eventTarget, type, listener, options) => {
      const fn =
        typeof options === 'object' && options?.once
          ? (event: Event) => {
              globalListeners.current.delete(listener);
              listener(event);
            }
          : listener;
      globalListeners.current.set(listener, { type, eventTarget, fn, options });
      eventTarget.addEventListener(type, fn, options);
    },
    [],
  );
  const removeGlobalListener = useCallback<GlobalListeners['removeGlobalListener']>(
    (eventTarget, type, listener, options) => {
      const fn = globalListeners.current.get(listener)?.fn || listener;
      eventTarget.removeEventListener(type, fn, options);
      globalListeners.current.delete(listener);
    },
    [],
  );
  const removeAllGlobalListeners = useCallback(() => {
    globalListeners.current.forEach((value, key) => {
      removeGlobalListener(value.eventTarget, value.type, key, value.options);
    });
  }, [removeGlobalListener]);

  useEffect(() => removeAllGlobalListeners, [removeAllGlobalListeners]);

  return { addGlobalListener, removeGlobalListener, removeAllGlobalListeners };
}
