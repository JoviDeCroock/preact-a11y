---
'preact-a11y': patch
---

- `NumberField` with `commitBehavior="validate"` and native validation blocks implicit form
  submission when Enter commits an out-of-range value.
- Collections no longer run actions or selection while an IME is composing, and activate once
  per key press instead of on every repeated keydown.
- Components chain user event handlers (such as `onClick` and `onKeyDown`) with their own
  handling instead of replacing them, and hooks no longer overwrite user props with `undefined`.
- A tooltip whose trigger unmounts during the warmup delay no longer opens afterwards.
