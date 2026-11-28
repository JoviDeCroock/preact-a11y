/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

const DOMPropNames = /* @__PURE__ */ new Set(['id']);
const labelablePropNames = /* @__PURE__ */ new Set([
  'aria-label',
  'aria-labelledby',
  'aria-describedby',
  'aria-details',
]);
const linkPropNames = /* @__PURE__ */ new Set([
  'href',
  'hrefLang',
  'target',
  'rel',
  'download',
  'ping',
  'referrerPolicy',
]);
const globalAttrs = /* @__PURE__ */ new Set(['dir', 'lang', 'hidden', 'inert', 'translate']);
const propRe = /^(data-.*)$/;

export interface FilterDOMPropsOptions {
  /** Include aria-label, aria-labelledby, aria-describedby, and aria-details. */
  labelable?: boolean;
  /** Include anchor attributes such as href, target, and rel. */
  isLink?: boolean;
  /** Include global attributes such as dir, lang, and hidden. */
  global?: boolean;
  /** Additional prop names to include. */
  propNames?: Set<string>;
}

/** Keeps id, data-*, and the requested attribute groups from a props object. */
export function filterDOMProps(
  props: object,
  opts: FilterDOMPropsOptions = {},
): Record<string, unknown> {
  const { labelable, isLink, global, propNames } = opts;
  const filtered: Record<string, unknown> = {};
  for (const prop in props) {
    if (
      Object.prototype.hasOwnProperty.call(props, prop) &&
      (DOMPropNames.has(prop) ||
        (labelable && labelablePropNames.has(prop)) ||
        (isLink && linkPropNames.has(prop)) ||
        (global && globalAttrs.has(prop)) ||
        propNames?.has(prop) ||
        propRe.test(prop))
    ) {
      filtered[prop] = (props as Record<string, unknown>)[prop];
    }
  }
  return filtered;
}
