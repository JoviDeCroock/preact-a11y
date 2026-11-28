/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX } from '../preactTypes';

export interface SeparatorProps {
  orientation?: 'horizontal' | 'vertical';
  /** The element the separator renders. `hr` has implicit separator semantics. @default 'hr' */
  elementType?: string;
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

export function useSeparator(props: SeparatorProps = {}) {
  // Horizontal is the implicit default orientation, so only vertical needs to be stated.
  const ariaOrientation = props.orientation === 'vertical' ? ('vertical' as const) : undefined;
  const labelling = {
    id: props.id,
    'aria-label': props['aria-label'],
    'aria-labelledby': props['aria-labelledby'],
  };
  return {
    separatorProps: {
      ...labelling,
      // `hr` is implicitly a horizontal separator. Historically this hook always returned the
      // role, so it is kept unless the caller states the element is an `hr`.
      role: props.elementType === 'hr' && !ariaOrientation ? undefined : ('separator' as const),
      'aria-orientation': ariaOrientation,
    } satisfies JSX.HTMLAttributes<HTMLElement>,
  };
}
