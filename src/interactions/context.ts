/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { createContext } from 'preact';
import type { RefObject } from '../preactTypes';
import type { PressProps } from '../types';

export interface PressResponderContextValue extends PressProps {
  register(): void;
  ref?: RefObject<Element>;
}

export const PressResponderContext = /* @__PURE__ */ Object.assign(
  /* @__PURE__ */ createContext<PressResponderContextValue | null>(null),
  { displayName: 'PressResponderContext' },
);
