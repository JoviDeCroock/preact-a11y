---
'preact-a11y': minor
---

Bring drag and drop, clipboard, token field, and internationalization closer to React Aria.

**Drag and drop**

- Keyboard and screen reader drags now run as a modal session, as in React Aria:
  - Tab and Shift+Tab move between drop targets and wrap back to the drag source. Arrow keys still cycle targets.
  - Enter drops when the key is released. Alt+Enter activates the current target. Escape, or Enter on the source, cancels.
  - All other keys and pointer events are swallowed during the session, focus is kept on drop targets, and content that is not a target is hidden from assistive technology.
- Targets are visited in document order, nested targets first. A target that contains the source is visited first.
- Assertive live-region announcements ("Started dragging…", "Drop complete.", "Drop canceled.") come from localized strings. Additional locales can be supplied through the `@react-aria/dnd` global string seam.
- Drag sources and drop targets get `aria-describedby` instructions that match the input modality (keyboard, touch, or virtual).
- Screen reader clicks start a drag, drop on a target, or cancel on the source. Real mouse clicks do not start accessible drags. Android TalkBack's native dragstart switches to the accessible flow.
- Keyboard drags now fire `onDropEnter`, `onDropExit`, and `onDropActivate` on standalone drop targets.
- Native drags:
  - Nested children no longer cause repeated enter and exit events.
  - `onDropActivate` fires after hovering without moving.
  - Modifier keys narrow the drop operation, with Mac and non-Mac mappings. The default operation order is move, copy, link.
  - The operations allowed by the source and the accepted drop effect override wrong values reported by the browser.
- Drag previews follow the pointer offset and are clamped to the preview bounds. Unmounting a source mid-drag fires `onDragEnd`.
- Data transfer:
  - `DragTypes` reads item types from the DataTransfer, so `getDropOperation` receives file MIME types. It handles Safari's hidden file types and excludes the internal mime types.
  - Firefox's phantom file items are ignored.
  - React Aria's multi-item payloads can be read, and directory contents are read page by page.
- Collections:
  - Arrow keys, Home, and End follow the keyboard delegate through before, on, and after positions.
  - Item targets no longer change the collection target while drop targets are being checked.
  - `activateButtonRef` activates the target instead of replacing it.
  - Cancelled drags report `isInternal: false`.
  - Drop indicators get `aria-roledescription` and stay reachable during keyboard drags from standalone sources. With the new optional `getTextValue` on the state, indicators get labels such as "Insert between A and B" and drag buttons get labels such as "Drag A" or "Drag 2 selected items".
  - Draggable items describe Alt + Enter (items with actions) and selected-item counts.
- `useClipboard` shares document listeners and prevents the default copy, cut, or paste whenever the focused element handles it.

**Token field**

- Arrow keys step over a whole token, including between adjacent tokens. Word movement uses Ctrl or Alt, and the direction flips in RTL locales.
- Home and End go to the line start or end, and the macOS line shortcuts work. Triple-click selects the whole line, tokens included.
- Backspace and Delete remove whole graphemes and tokens. Word deletion, line deletion, and deleting a selection all work.
- Caret positions now map correctly in values that do not alternate text and tokens.
- Undo and redo work from the keyboard and from input events. Typing in a row is undone as one step, and undo restores deleted tokens with their values.
- Dropped and `beforeinput` pasted content is inserted, and dragging within the field moves the content. Newlines become spaces in single-line fields.
- Browser formatting commands are blocked.
- IME composition is applied at compositionend, and tokens keep their values.
- A disabled field is no longer focusable and does not call `onKeyDown` or `onKeyUp`. A read-only field blocks editing.
- New `autoFocus`, `excludeFromTabOrder`, `onFocus`, `onBlur`, and `onFocusChange` props.
- `setTokenFieldSelection` keeps the selection direction and also accepts React Aria's `{anchor, current}` form.

**Internationalization**

- Without a `locale`, `I18nProvider` and `useLocale` follow `navigator.language` and update on `languagechange`. Invalid tags fall back to `en-US`. An inner provider without a locale resets to the default locale.
- RTL detection uses React Aria's script and language lists.
- Formatter hooks share global caches keyed by locale and options. `useDateFormatter` accepts `calendar`.
- `useFilter` uses search collation with NFC normalization and handles matches of different lengths.
- `LocalizedStringFormatter` formats ICU messages: variables, number, plural, selectordinal, and select.
