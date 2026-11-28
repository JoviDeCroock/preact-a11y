/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

export function focusWithoutScrolling(element: HTMLElement | SVGElement | null | undefined): void {
  element?.focus({ preventScroll: true });
}
