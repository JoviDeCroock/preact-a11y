/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

/** An event whose propagation is stopped by default unless the handler opts out. */
export type BaseEvent<E extends Event> = E & {
  /**
   * Events stop propagation to parent elements by default. Call this to let a parent handle the
   * event as well.
   */
  continuePropagation(): void;
};

/**
 * Wraps an event handler so the event stops propagating after it runs, unless the handler calls
 * `continuePropagation()`. Preact passes native events, so the method is attached to the event.
 */
export function createEventHandler<E extends Event>(
  handler?: (event: BaseEvent<E>) => void,
): ((event: E) => void) | undefined {
  if (!handler) return undefined;

  return (event: E) => {
    let shouldStopPropagation = true;
    const previous = (event as unknown as Partial<BaseEvent<E>>).continuePropagation;
    Object.defineProperty(event, 'continuePropagation', {
      configurable: true,
      value() {
        shouldStopPropagation = false;
      },
    });

    try {
      handler(event as BaseEvent<E>);
    } finally {
      if (previous) {
        Object.defineProperty(event, 'continuePropagation', {
          configurable: true,
          value: previous,
        });
      }
    }

    if (shouldStopPropagation) event.stopPropagation();
  };
}
