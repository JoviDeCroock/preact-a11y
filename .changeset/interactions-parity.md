---
'preact-a11y': minor
---

Bring interactions, button, link and toggle button to parity with react-aria 3.53.

- `usePress` rewritten: click-based `onPress`, virtual clicks, document-level release, `continuePropagation()`, text-selection guard, `preventFocusOnPress`, link/checkbox key rules, `isPressed`, `PressResponder`/`ClearPressResponder`.
- Add `setInteractionModality`, `getInteractionModality`, `useInteractionModality`, `isFocusVisible` and `addWindowFocusTracking`.
- `useHover`, `useFocus`, `useFocusWithin`, `useFocusRing`, `useKeyboard`, `useFocusable` (`FocusableProvider`), `useLongPress`, `useMove`, `useInteractOutside` and `useContextMenu` follow upstream semantics; keyboard events stop propagation unless `continuePropagation()` is called.
- `useButton` supports non-button element types, form props and `allowFocusWhenDisabled`; `useLink` handles router navigation and modifier keys; `useToggleButton` accepts a toggle state.
- `Button`, `Link` and `ToggleButton` expose `data-hovered`, `data-focused`, `data-focus-visible` (and `data-current` on `Link`).
- `mergeProps` skips nullish sources and merges refs; `mergeRefs`/`useObjectRef` honor ref cleanups; new `filterDOMProps`, `openLink` and platform helpers.
- `VisuallyHidden` with `isFocusable` reveals its content while focus is within it.
