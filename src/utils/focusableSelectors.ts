/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

// Precomputed selector strings: building them with `.join()` at module scope would keep them in
// every bundle, because bundlers can't prove the call is free of side effects.
//
// Built from: input:not([disabled]):not([type=hidden]) | select:not([disabled]) | textarea:not([disabled]) | button:not([disabled]) | a[href] | area[href] | summary | iframe | object | embed | audio[controls] | video[controls] | [contenteditable]:not([contenteditable^="false"])

/** Elements that can receive focus. */
export const FOCUSABLE_ELEMENT_SELECTOR =
  'input:not([disabled]):not([type=hidden]):not([hidden]),select:not([disabled]):not([hidden]),textarea:not([disabled]):not([hidden]),button:not([disabled]):not([hidden]),a[href]:not([hidden]),area[href]:not([hidden]),summary:not([hidden]),iframe:not([hidden]),object:not([hidden]),embed:not([hidden]),audio[controls]:not([hidden]),video[controls]:not([hidden]),[contenteditable]:not([contenteditable^="false"]),[tabindex]:not([disabled]):not([hidden])';

/** Elements reachable with Tab. */
export const TABBABLE_ELEMENT_SELECTOR =
  'input:not([disabled]):not([type=hidden]):not([hidden]):not([tabindex="-1"]),select:not([disabled]):not([hidden]):not([tabindex="-1"]),textarea:not([disabled]):not([hidden]):not([tabindex="-1"]),button:not([disabled]):not([hidden]):not([tabindex="-1"]),a[href]:not([hidden]):not([tabindex="-1"]),area[href]:not([hidden]):not([tabindex="-1"]),summary:not([hidden]):not([tabindex="-1"]),iframe:not([hidden]):not([tabindex="-1"]),object:not([hidden]):not([tabindex="-1"]),embed:not([hidden]):not([tabindex="-1"]),audio[controls]:not([hidden]):not([tabindex="-1"]),video[controls]:not([hidden]):not([tabindex="-1"]),[contenteditable]:not([contenteditable^="false"]):not([hidden]):not([tabindex="-1"]),[tabindex]:not([tabindex="-1"]):not([disabled])';

/** Focusable candidates including any `[tabindex]`; callers filter hidden and inert elements. */
export const FOCUSABLE_CANDIDATE_SELECTOR =
  'input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),button:not([disabled]),a[href],area[href],summary,iframe,object,embed,audio[controls],video[controls],[contenteditable]:not([contenteditable^="false"]),[tabindex]';
