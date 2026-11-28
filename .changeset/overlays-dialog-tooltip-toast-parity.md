---
'preact-a11y': minor
---

Bring overlays, dialogs, tooltips and toasts to parity with React Aria 3.53:

- `FocusScope` is now a full port: Tab/Shift+Tab wrapping with `contain`, nested and portaled scopes, `autoFocus`, and `restoreFocus`, which also accepts a ref or a function and falls back when the previously focused node is gone. Focus is restored asynchronously, in an animation frame. The scope no longer renders a wrapper `div` unless you pass `className` or `style`. New exports: `createFocusManager`, `getFocusableTreeWalker` and `isElementInChildOfActiveScope`. Focus managers support `wrap`, `tabbable`, `accept` and `from`.
- `useOverlay`:
  - Only the top-most overlay closes, on Escape or on an outside press.
  - Outside presses are stopped before they reach the element underneath.
  - Presses inside top-layer elements, such as toast regions, are ignored.
  - Adds `isKeyboardDismissDisabled`. `shouldCloseOnBlur` now ignores focus lost to the body and focus that moves into child scopes.
- `ariaHideOutside`:
  - Supports nested calls with ref counting, and restores the previous `aria-hidden` value.
  - Hides nodes added while it is active.
  - Keeps live announcers and top-layer elements visible.
  - Adds `keepVisible` and an `{ shouldUseInert }` option.
- `usePreventScroll` uses nested counting and restores the previous styles. It reserves the scrollbar gutter, and on iOS it blocks touch scrolling outside scrollable regions.
- `useOverlayPosition` now uses React Aria's `calculatePosition` for placement, flipping, offset, cross offset, the arrow, `maxHeight` and containers that are themselves positioned. It closes when the trigger scrolls, and adds `scrollRef` and `onClose: null`.
- `usePopover`:
  - Modal popovers hide outside content with `inert` and prevent scrolling.
  - Non-modal popovers close when the trigger scrolls.
  - The trigger is excluded from outside dismissal.
- `useModalOverlay`, `useOverlayTrigger`, `usePopover`, `useTooltipTrigger`, `useTooltip`, `useToast` and `useToastRegion` also accept React Aria's `(props, state, ref)` signatures.
- `useOverlayTrigger` only sets `aria-haspopup` for menus and listboxes.
- `DismissButton` is no longer reachable with Tab, and accepts `aria-label` and `aria-labelledby`.
- `useDialog` focuses the dialog on mount unless something inside it is already focused, and accepts `isEntering`. It points `aria-labelledby` at the title only when the title is rendered. It wires `aria-describedby` for alert dialogs, and warns in development when the dialog has no accessible name.
- Adds `useTooltipTriggerState`, with a global warmup and cooldown shared by all tooltips. Tooltips open on focus only when focus is visible, close on press, on Escape and on blur, and support `trigger="focus"` and `shouldCloseOnPress`. The `Tooltip` component is now positioned with `useOverlayPosition`.
- `useToast` content defaults to `role="alert"`; `priority: 'polite'` uses `role="status"`. Content stays hidden until after mount so screen readers announce it.
- `useToastRegion` is reachable with F6 and pauses timers while hovered or focused. When the focused toast closes, focus moves to a remaining toast. When the last toast closes, focus returns to where it was before.
- `ToastRegion` mounts its landmark with the first toast, so a custom `aria-label` region is reachable with F6.
- `Modal` renders a dismiss button when `isDismissable`. It accepts `isEntering`, `restoreFocus` and `dismissButtonLabel`.
