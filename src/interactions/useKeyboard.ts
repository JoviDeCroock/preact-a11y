/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, TargetedKeyboardEvent } from '../preactTypes';
import { createEventHandler, type BaseEvent } from './createEventHandler';

export type KeyboardEvent = BaseEvent<TargetedKeyboardEvent<HTMLElement>>;

export interface KeyboardEvents {
  /** Handler that is called when a key is pressed. */
  onKeyDown?: (event: KeyboardEvent) => void;
  /** Handler that is called when a key is released. */
  onKeyUp?: (event: KeyboardEvent) => void;
}

export interface KeyboardProps extends KeyboardEvents {
  /** Whether the keyboard events should be disabled. */
  isDisabled?: boolean;
}

export interface KeyboardResult {
  /** Props to spread onto the target element. */
  keyboardProps: Pick<JSX.HTMLAttributes<HTMLElement>, 'onKeyDown' | 'onKeyUp'>;
}

/**
 * Handles keyboard interactions for a focusable element. Events stop propagating to parent
 * elements after the handler runs unless it calls `event.continuePropagation()`.
 */
export function useKeyboard(props: KeyboardProps = {}): KeyboardResult {
  return {
    keyboardProps: props.isDisabled
      ? {}
      : {
          onKeyDown: createEventHandler(props.onKeyDown),
          onKeyUp: createEventHandler(props.onKeyUp),
        },
  };
}
