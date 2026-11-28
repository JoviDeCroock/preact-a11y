# preact-a11y

## 0.1.0

### Minor Changes

- [`327b35b`](https://github.com/JoviDeCroock/preact-a11y/commit/327b35b8c99978307957798952ed8833801bad5c) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add search field and locale-aware number field primitives with clearing, parsing, bounds, step buttons, and arrow-key stepping.

- [`41a407b`](https://github.com/JoviDeCroock/preact-a11y/commit/41a407b4f7bf74671ffd5540e135081a0ff37414) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add pointer and keyboard movement, long-press recognition, and normalized context-menu primitives.

- [`c546891`](https://github.com/JoviDeCroock/preact-a11y/commit/c54689180193116678f8089666eacaa7a8c0feb5) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add focus-scoped clipboard interactions, multi-format data transfer serialization, typed text,
  file, and directory drop items, and runtime item guards.

- [`484f76c`](https://github.com/JoviDeCroock/preact-a11y/commit/484f76cd7c52af3464fc203980ae82cd7432852e) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add Preact-native collection construction factories and collection-agnostic autocomplete with filtering, virtual focus, disabled-item skipping, keyboard navigation, and pointer interaction.

- [`4be8366`](https://github.com/JoviDeCroock/preact-a11y/commit/4be8366abf33536a523300a4ee4b82d73b9be0db) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add Preact-native list keyboard and drop-target delegates with disabled-item skipping, collated
  typeahead, RTL stacks, spatial grids, paging, and before/on/after target geometry.

- [`ed83647`](https://github.com/JoviDeCroock/preact-a11y/commit/ed83647a864c5de82003818741868c90ab6a597b) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add Preact-native draggable and droppable collection hooks, item targets, drop indicators, internal move/reorder routing, native pointer transfer, and keyboard drop navigation.

- [`e0f5a3b`](https://github.com/JoviDeCroock/preact-a11y/commit/e0f5a3bd28a361d0dcc835827089fdece77669cb) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add Preact-native listbox and menu section hooks with presentational headings and labeled group semantics.

- [#19](https://github.com/JoviDeCroock/preact-a11y/pull/19) [`a6e1ebc`](https://github.com/JoviDeCroock/preact-a11y/commit/a6e1ebcef41a06ddeea2a8564a4e343823b4d7d7) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Collections parity with React Aria (listbox, grid list, tree, tag group, autocomplete):

  - New selection model shared by `ListBox`, `GridList`, `Tree` and `TagGroup` (and available to the hooks through an optional `selectionManager` contract): `selectionBehavior="toggle" | "replace"` (selection follows focus, Ctrl/Cmd+click and Ctrl+Arrow/Ctrl+Space toggling), Shift+click and Shift+Arrow range selection, Ctrl/Cmd+Shift+Home/End, Ctrl/Cmd+A select all, Escape clears (`escapeKeyBehavior`) and only stops propagation when it clears, `disallowEmptySelection`, single selection deselects on re-press, `disabledKeys` with `disabledBehavior="all" | "selection"`, touch long press enters selection mode, virtual (screen reader) clicks toggle.
  - Actions follow React Aria's primary/secondary model: `onAction` on the collection and on items (`Option`, `GridListItem`, `Tag`), Enter performs actions while Space selects, double click performs actions in `replace` mode, tree rows without selection toggle expansion on Enter/click.
  - Keyboard navigation: PageUp/PageDown, focus wrapping (`shouldFocusWrap`), horizontal orientation and grid layouts (`orientation`, `layout`) with RTL support, 1s typeahead that cycles repeated characters and accepts spaces, Shift+Tab into a collection focuses the last (selected) item, initial focus prefers the first selected item, `autoFocus` accepts `true`.
  - Focus recovery when the focused item (or a focused remove button) is removed; focus stays in the collection.
  - Grid list: Tab navigation into the focused row (`keyboardNavigationBehavior="tab"`, grid/horizontal layouts), RTL child navigation, ArrowLeft from a row wraps to its last control, rows are labelled by `textValue`, `aria-selected` only on selectable rows, `aria-colindex`, `renderEmptyState`.
  - Tree: RTL expand/collapse keys, expand buttons out of the tab order (skipped by F2) that focus their row, `disabledKeys`, `renderEmptyState`.
  - Tag group: Tab reaches the focused tag's remove button, Delete/Backspace on a remove button removes its tag, disabled tags cannot be removed, `escapeKeyBehavior`, `onAction`.
  - Listbox: new `ListBoxItem` alias and `ListBoxSection`, `aria-selected` omitted when selection is off, option `textValue`, label/description ids, `aria-posinset`/`aria-setsize`, `renderEmptyState`, `allowDuplicateSelectionEvents`.
  - Components forward `id` to the collection element instead of dropping it.
  - `useAutocomplete`: no longer throws on input events without `inputType`, focuses the first match after the filtered collection renders (including IME composition), drops virtual focus from filtered-out items, keeps DOM focus in the input on mouse down, no wrapping at the ends, Shift+Home/End and Left/Right are left to the text field without a focused item.
  - `Collection` `dependencies` now invalidate by value; `useListBoxSection` ignores empty headings.

- [`484f76c`](https://github.com/JoviDeCroock/preact-a11y/commit/484f76cd7c52af3464fc203980ae82cd7432852e) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add Preact-native color areas, sliders, wheels, channel and hexadecimal fields, CSS serialization, and accessible color swatches using a consumer-owned color state contract.

- [`77d05d1`](https://github.com/JoviDeCroock/preact-a11y/commit/77d05d12da92a8dd9d93aa67456cf91eab33c775) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add a locale-filtered combobox primitive with active-descendant navigation, form synchronization, and controlled or uncontrolled input and selection.

- [`484f76c`](https://github.com/JoviDeCroock/preact-a11y/commit/484f76cd7c52af3464fc203980ae82cd7432852e) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add Preact-native date and time segments, picker relationships, calendar grids and cells, month and year pickers, and date-range navigation using consumer-owned state contracts.

- [#19](https://github.com/JoviDeCroock/preact-a11y/pull/19) [`a6e1ebc`](https://github.com/JoviDeCroock/preact-a11y/commit/a6e1ebcef41a06ddeea2a8564a4e343823b4d7d7) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Bring date, calendar, and color hooks closer to React Aria.

  - Calendars honor `minValue`/`maxValue`, `isDisabled`/`isReadOnly`, `pageBehavior`, `firstDayOfWeek` (locale-aware by default), Shift+Page year paging, per-duration Home/End, unavailable dates that stay focusable, range selection by keyboard, click and pointer drag, and announce visible-range and selection changes.
  - Date segments follow React Aria typing auto-advance, wrap on arrows, support Page/Home/End, Backspace digit deletion, localized segment names and AM/PM typing; date fields render a hidden form input (`name`, `form`) and expose `isInvalid`.
  - Date pickers wire `Alt+ArrowDown`, Escape focus return, labelled calendar buttons and forward calendar constraints.
  - Color: `parseColor` and `colorToString` handle hex/rgb/hsl/hsb with alpha, plus channel ranges, color naming, 2D slider semantics for `ColorArea`, ring hit-testing for `ColorWheel`, and form names on color inputs.
  - Adds `Calendar`, `RangeCalendar`, `ColorSwatch`, `ColorSlider`, `ColorArea`, `ColorWheel` and `ColorField` components.

- [`146be40`](https://github.com/JoviDeCroock/preact-a11y/commit/146be40c3f282707a49e187d154ccc88c125bf43) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add disclosure and tabs primitives with roving focus and automatic or manual keyboard activation.

- [#19](https://github.com/JoviDeCroock/preact-a11y/pull/19) [`a6e1ebc`](https://github.com/JoviDeCroock/preact-a11y/commit/a6e1ebcef41a06ddeea2a8564a4e343823b4d7d7) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Bring drag and drop, clipboard, token field, and internationalization closer to React Aria.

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

- [`dbce3c8`](https://github.com/JoviDeCroock/preact-a11y/commit/dbce3c8ff9a1028c9b497ac61edb4d2db1c2c681) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add Preact-native drag sources, drop targets, custom drag previews, drop-operation negotiation,
  keyboard target navigation, focus recovery, and assistive-technology announcements.

- [`5207487`](https://github.com/JoviDeCroock/preact-a11y/commit/5207487ef536487a1e33fcf64d5b996911208483) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add reusable label, progress bar, meter, and separator primitives with normalized accessible values.

- [`7641c2a`](https://github.com/JoviDeCroock/preact-a11y/commit/7641c2a7c018ffcdfd00ca70ed12d3eb6e001d22) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add Preact-native Focusable, Pressable, and FocusRing composition components, scoped focus
  management, and F6 plus imperative landmark navigation.

- [`2173cfc`](https://github.com/JoviDeCroock/preact-a11y/commit/2173cfc9d4d58c5df67be1c8fe871d605d20525a) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add Preact-native switch, radio group, field labeling, validation messaging, and text field primitives.

- [#19](https://github.com/JoviDeCroock/preact-a11y/pull/19) [`a6e1ebc`](https://github.com/JoviDeCroock/preact-a11y/commit/a6e1ebcef41a06ddeea2a8564a4e343823b4d7d7) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Bring form fields and controls to React Aria parity.

  - Validation model: `validate`, `validationBehavior` (`'aria'` for hooks, `'native'` by default for components), native constraint validity with custom validity sync, errors shown on submit/commit in native mode, focus on the first invalid field, `errorMessage` as a function of the validation result, and hooks returning `isInvalid`/`validationErrors`/`validationDetails`. New `Form` (server `validationErrors`, default `validationBehavior`) and `FieldError` primitives.
  - Form integration: `name`/`value`/`form` attributes and form reset restoring default values across TextField, SearchField, NumberField, Checkbox, Switch, RadioGroup, CheckboxGroup and Slider.
  - `useField`/`useLabel`: a visible label combines with `aria-labelledby`; new `labelElementType`, `aria-details` and `id` support.
  - TextField: controlled/uncontrolled state, textarea support, `aria-required` vs `required` by validation behavior, and more input attributes and events.
  - SearchField: Enter calls `onSubmit`, Escape clears (and only stops propagation when it cleared), the clear button stays out of the tab order and keeps focus in the input, plus `data-empty`.
  - NumberField: locale parsing (currency, percent, units, accounting, other numbering systems), rejection of invalid typed characters, step snapping and clamping on commit, `commitBehavior`, PageUp/PageDown/Home/End, wheel stepping while focused, press-and-hold step buttons (including touch), step buttons labelled with the field label, paste handling, and a hidden input that submits the raw value.
  - Checkbox/Switch: validation, indeterminate sync, read-only handling, and `data-invalid`/`data-readonly`/`data-required`/`data-indeterminate`.
  - RadioGroup: roving tabindex, arrow keys that wrap, skip disabled radios and flip in RTL, group-level required and `validate`, and radios described by the group's help text. `useRadioGroup` returns `state`, and `useRadio(props, state, ref)` is supported.
  - CheckboxGroup: required/`validate` on the selected values, items get `required` only while nothing is selected, plus descriptions and reset. `useCheckboxGroup` returns `state`, and `useCheckboxGroupItem(props, state, ref)` is supported.
  - ToggleButtonGroup: single selection renders a `radiogroup` of `radio` buttons, multiple selection a `toolbar`. Arrow keys flip in RTL and Tab leaves the group. Also accepts `selectedKeys`/`defaultSelectedKeys`/`onSelectionChange`.
  - Slider: values snap to the step grid from `minValue`, page size follows React Aria, the track press moves the closest thumb and lets you drag, RTL/vertical positioning, `onChangeEnd` after drags and keyboard steps, thumbs labelled by the slider label, `aria-orientation`/`aria-required`/`aria-invalid`/`aria-describedby` on thumbs, output `for`, per-thumb `name` and `form`, and reset.

- [`1b10262`](https://github.com/JoviDeCroock/preact-a11y/commit/1b10262b9968f7640dc342b61cb2f692f7adf9fc) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add callback chaining, stable ID, object ref, RTL detection, and SSR state utilities implemented with Preact hooks.

- [`b249caf`](https://github.com/JoviDeCroock/preact-a11y/commit/b249caff808613a1d17d59545bd380faee90ca40) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add Preact-native grid-list primitives with selection, typeahead, disabled-row navigation,
  nested control navigation, sections, and selection checkboxes.

- [`11badcc`](https://github.com/JoviDeCroock/preact-a11y/commit/11badcc487fdd0225b8b55fe9e7d03527544d1ff) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add checkbox group and toggle button group primitives with shared state, disabled/read-only behavior, and arrow-key navigation.

- [`e975cc0`](https://github.com/JoviDeCroock/preact-a11y/commit/e975cc015970a42a1e7ad2d238c0f37f3673c264) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add keyboard, focus-within, and completed outside-interaction primitives.

- [#19](https://github.com/JoviDeCroock/preact-a11y/pull/19) [`a6e1ebc`](https://github.com/JoviDeCroock/preact-a11y/commit/a6e1ebcef41a06ddeea2a8564a4e343823b4d7d7) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Bring interactions, button, link and toggle button to parity with react-aria 3.53.

  - `usePress` rewritten: click-based `onPress`, virtual clicks, document-level release, `continuePropagation()`, text-selection guard, `preventFocusOnPress`, link/checkbox key rules, `isPressed`, `PressResponder`/`ClearPressResponder`.
  - Add `setInteractionModality`, `getInteractionModality`, `useInteractionModality`, `isFocusVisible` and `addWindowFocusTracking`.
  - `useHover`, `useFocus`, `useFocusWithin`, `useFocusRing`, `useKeyboard`, `useFocusable` (`FocusableProvider`), `useLongPress`, `useMove`, `useInteractOutside` and `useContextMenu` follow upstream semantics; keyboard events stop propagation unless `continuePropagation()` is called.
  - `useButton` supports non-button element types, form props and `allowFocusWhenDisabled`; `useLink` handles router navigation and modifier keys; `useToggleButton` accepts a toggle state.
  - `Button`, `Link` and `ToggleButton` expose `data-hovered`, `data-focused`, `data-focus-visible` (and `data-current` on `Link`).
  - `mergeProps` skips nullish sources and merges refs; `mergeRefs`/`useObjectRef` honor ref cleanups; new `filterDOMProps`, `openLink` and platform helpers.
  - `VisuallyHidden` with `isFocusable` reveals its content while focus is within it.

- [`41440f2`](https://github.com/JoviDeCroock/preact-a11y/commit/41440f270fcaf5f7057f31746c40256e8c5113e1) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add a Preact-native internationalization provider with locale direction, collation, filtering, and date, number, and list formatters.

- [`2820ce9`](https://github.com/JoviDeCroock/preact-a11y/commit/2820ce9fa8b17d16a70359d5cb4aa0668228c988) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add native link and toggle button primitives with correct keyboard activation semantics.

- [`6a984d1`](https://github.com/JoviDeCroock/preact-a11y/commit/6a984d131010bc8726927de1663ca97e33bfa1be) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add listbox and option primitives with active-descendant focus, single or multiple selection, disabled-item skipping, and typeahead.

- [`cba689e`](https://github.com/JoviDeCroock/preact-a11y/commit/cba689e618c63cd1229aa43d1c956088741f136c) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add native localized string dictionaries and formatters with locale fallback, pluralization, number formatting, and selection helpers.

- [#19](https://github.com/JoviDeCroock/preact-a11y/pull/19) [`a6e1ebc`](https://github.com/JoviDeCroock/preact-a11y/commit/a6e1ebcef41a06ddeea2a8564a4e343823b4d7d7) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Menu, Select, and ComboBox parity with React Aria:

  - `useMenuTrigger`/`MenuTrigger`: `trigger="press" | "longPress" | "contextMenu"`, mouse opens on press start (press-drag-release), Enter/Space/Alt+Arrow keys, localized long-press description, `menuProps` return, focus restore only when focus was in the menu.
  - `Menu`/`MenuItem`: `selectionMode` with `menuitemradio`/`menuitemcheckbox` roles, `defaultSelectedKeys`/`onSelectionChange`, `disabledKeys`, `shouldCloseOnSelect` (menu, section, item) with React Aria's close heuristics, `shouldFocusWrap`, item `onAction`, `textValue`, link items (`href`, RouterProvider), hover focus, 1s typeahead with spaces, `renderEmptyState`, `autoFocus={true}`, data-\* state attributes.
  - New `MenuSection` and `SubmenuTrigger` components; `useSubmenuTrigger` now opens with Enter/Space/ArrowRight (RTL aware), only moves focus on keyboard open, restores focus to activedescendant menus, and keeps submenus open while the pointer moves towards them.
  - `useSelect`/`Select`: trigger labelled by value then label, label click focuses the trigger, typeahead and ArrowLeft/Right selection on the closed trigger, description/error message, `isInvalid`, native required validation, form reset, `form`/`autoComplete`, multiple selection (`selectionMode`, `value`/`defaultValue`/`onChange`), controlled open state, Tab closes.
  - `useHiddenSelect`/`HiddenSelect`: `form`, `autoComplete`, multiple values, `validationBehavior`, reset and invalid handling, labelled native select.
  - `useComboBox`/`ComboBox`: `menuTrigger` (input/focus/manual), button shows all items, Enter/Tab commit, Escape reverts or clears, blur commits or reverts per `allowsCustomValue`, `allowsEmptyCollection`, `formValue`, hidden key input, form reset and native validation, localized button/listbox labels, option-count announcements, no focus wrap by default (`shouldFocusWrap`).

- [`0b8ca58`](https://github.com/JoviDeCroock/preact-a11y/commit/0b8ca582b489beeb18ad028ef255815d5c706b3b) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add menu, menu item, and menu trigger primitives with active focus, typeahead, disabled-item skipping, and dismissal behavior.

- [`da51809`](https://github.com/JoviDeCroock/preact-a11y/commit/da518095f8f09fb5ca0432d2072a2444ac8c3e58) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add the initial Preact-native interaction, focus, button, checkbox, and visually hidden accessibility primitives.

- [`cbbde4a`](https://github.com/JoviDeCroock/preact-a11y/commit/cbbde4ad227fc2727d81c40925a053e37120401a) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add controlled, Preact-native submenu and interactive preview trigger hooks with keyboard, pointer, focus, long-press, RTL, and focus-handoff behavior.

- [`64821e6`](https://github.com/JoviDeCroock/preact-a11y/commit/64821e64686736b342ce82fd35de358e385926ac) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add modal, overlay dismissal, outside hiding, scroll prevention, dismiss button, and focus scope primitives.

- [`5418d22`](https://github.com/JoviDeCroock/preact-a11y/commit/5418d22798fd765b0d77d64b4c8f51d9d8e45421) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add Preact-native portals, overlay focus containers, configurable portal providers, and nested
  modal providers that hide parent application content from assistive technology.

- [#19](https://github.com/JoviDeCroock/preact-a11y/pull/19) [`a6e1ebc`](https://github.com/JoviDeCroock/preact-a11y/commit/a6e1ebcef41a06ddeea2a8564a4e343823b4d7d7) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Bring overlays, dialogs, tooltips and toasts to parity with React Aria 3.53:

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

- [`d25e9bf`](https://github.com/JoviDeCroock/preact-a11y/commit/d25e9bff7cf855354c3fe7aa2cbab2b1854d5391) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add overlay-trigger, collision-aware positioning, popover, and modal-overlay primitives
  with Preact-native controlled and uncontrolled composition.

- [`f7f1444`](https://github.com/JoviDeCroock/preact-a11y/commit/f7f1444a2dcddd704042851b3c69e5524e3a1cc6) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add a Preact-native RouterProvider that delegates eligible same-origin links to client routers
  while preserving native behavior for modified clicks, downloads, and external targets.

- [`b80a82c`](https://github.com/JoviDeCroock/preact-a11y/commit/b80a82c611233f12e58942fc98de9c2fe770eb66) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add select and hidden native select primitives with listbox navigation, form integration, dismissal, and focus restoration.

- [`daedc98`](https://github.com/JoviDeCroock/preact-a11y/commit/daedc98866dd11afe666675b43d293b1416e3339) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add Preact-native single and multi-thumb slider primitives with keyboard, pointer, form,
  constraint, and locale-aware value behavior.

- [`53a4ae8`](https://github.com/JoviDeCroock/preact-a11y/commit/53a4ae877a9f642e079a2fd1ca2a08f40d3ed579) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add breadcrumbs, non-modal dialog, and orientation-aware toolbar primitives.

- [#19](https://github.com/JoviDeCroock/preact-a11y/pull/19) [`a6e1ebc`](https://github.com/JoviDeCroock/preact-a11y/commit/a6e1ebcef41a06ddeea2a8564a4e343823b4d7d7) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Table, tabs, disclosure, navigation, landmark, and feedback parity with React Aria:

  - Table: initial focus on the first body row/cell, `focusMode="row" | "cell"`, column-header navigation (with wrapping), RTL arrows, Home/End and Ctrl/Cmd+Home/End, PageUp/PageDown, typeahead, pointer focus, and focus recovery when the focused row is removed.
  - Table selection: Shift+Arrow and Shift+click ranges, Ctrl/Cmd+A, Escape to clear (`escapeKeyBehavior`), `selectionBehavior="replace"`, `disallowEmptySelection`, `disabledKeys`, an indeterminate select-all checkbox (DOM state kept in sync), and press-to-act rows (`onRowAction` with no selection, or in toggle mode before anything is selected).
  - Table sorting: Enter/Space on headers, a hidden "sortable column" description, and localized live announcements when the sort changes. Resizing: localized `aria-valuetext`, keyboard resizing (F2 on a resizable header, arrows, Home/End, Enter/Escape returns focus), RTL-aware pointer drag with min/max clamping, `onResizeStart`/`onResizeEnd`, and resizer presses no longer sort. `TableBody` supports `renderEmptyState`. Hook cells, rows, and headers now emit the data attributes needed for navigation.
  - Tabs: always select a tab (first enabled one by default), `disabledKeys`, `isDisabled`, `shouldFocusWrap`, RTL and vertical left/right keys, typeahead, a manual-activation tab stop that follows focus, panels that are only tabbable without tabbable content, `aria-controls` only on the selected tab, whitespace-safe ids, and `shouldForceMount` (inactive panels are no longer mounted by default).
  - Disclosure: `hidden="until-found"` with `beforematch` expansion, `aria-hidden` on collapsed panels, no toggling on held keys, composable `DisclosureTrigger`/`DisclosurePanel`, and a new `DisclosureGroup` (`allowsMultipleExpanded`, controlled/uncontrolled `expandedKeys`, `isDisabled`).
  - Breadcrumbs: the last item is current automatically, `isDisabled`, `onAction`, custom `aria-current`, and router-aware links.
  - Toolbar: focusable items in nested groups (including links, inputs and programmatically focusable items), RTL, Tab/Shift+Tab exit with keyboard focus restoration, nested toolbars become groups, and arrow keys no longer wrap (matching React Aria).
  - Landmarks: Alt+F6 focuses main, the last focused element in a landmark is restored, nested landmarks resolve to the innermost one, aria-hidden landmarks are skipped, a cancelable `react-aria-landmark-navigation` event fires on wrap, landmarks are only focusable while targeted, and duplicate role/label warnings in development.
  - ProgressBar/Meter: non-percent `formatOptions` format the raw value, indeterminate bars keep `aria-valuemin`/`aria-valuemax`, rich value labels, and a `--percentage` style variable. Separator supports `elementType` and no longer adds a redundant role to a horizontal `hr`.
  - RouterProvider: adds `useRouter`, `openLink`, `useLinkProps`, `useSyntheticLinkProps`, and `handleLinkClick` helpers so non-anchor elements can open links with modifier-key, target, and `useHref` support.

- [`ffa023c`](https://github.com/JoviDeCroock/preact-a11y/commit/ffa023caef45249e8270bd2e1f2a152ba778a93d) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add Preact-native table primitives with two-dimensional navigation, sorting, row selection,
  select-all controls, nested actions, and accessible column resizing.

- [`1fcaf7f`](https://github.com/JoviDeCroock/preact-a11y/commit/1fcaf7f4c549e9af7fc3d474eaaf75851d834c44) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add Preact-native tag-group primitives with horizontal navigation, selection, removal,
  live collection updates, empty states, and post-removal focus recovery.

- [`24d4c84`](https://github.com/JoviDeCroock/preact-a11y/commit/24d4c843572d67fb37c7a4c32e67027711e1bccd) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add Preact-native toast and toast-region primitives with live announcements, timeout
  pausing, Escape dismissal, and focus restoration.

- [`490027e`](https://github.com/JoviDeCroock/preact-a11y/commit/490027e001ce382b736ae8cf1cfc74facad6da42) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add Preact-native token field and token hooks with atomic DOM selection helpers, editable segment operations, clipboard transfer, IME state signals, labels, descriptions, and submission behavior.

- [`90e81e0`](https://github.com/JoviDeCroock/preact-a11y/commit/90e81e063a48d7f652a155ae63d070c30d263a50) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add Preact-native tooltip and tooltip-trigger primitives with hover/focus timing,
  descriptions, Escape dismissal, and hoverable-content support.

- [`2efdefa`](https://github.com/JoviDeCroock/preact-a11y/commit/2efdefa119f846cc101e9237ef268f2e4c3e8783) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Add Preact-native tree-grid primitives with hierarchical metadata, controlled expansion,
  parent/child keyboard navigation, selection, typeahead, and nested control access.

### Patch Changes

- [`0112eac`](https://github.com/JoviDeCroock/preact-a11y/commit/0112eac9227c9706bde5fb394ea90922b71d61a7) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Support Preact 10.11 and newer throughout the Preact 10 line, including stable ARIA and event
  types for consumers on older Preact declarations.

- [#16](https://github.com/JoviDeCroock/preact-a11y/pull/16) [`7293214`](https://github.com/JoviDeCroock/preact-a11y/commit/729321457d49e6a553f14d153f9ce84b0a712d1c) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Support Preact 11 (11.0.0-rc.2 and later) alongside Preact 10.11+.

  - The `JSX` attribute types derive from `JSX.IntrinsicElements`, since Preact 11 removed
    `JSX.HTMLAttributes`. `JSX.CSSProperties` is now an interface.
  - `role`, input `type` and `list`, and anchor `href` accept any value, so prop bags stay spreadable
    onto Preact 11's per-element ARIA types.
  - Prop bag and component prop types no longer declare `ref`, which Preact 10 never passes to
    function components and the components overwrite on Preact 11. Use `elementRef`; the slider's
    `trackProps` and thumb `inputProps` still carry the refs they were given.
  - `JSX.InputHTMLAttributes` narrows `defaultValue` to `string` and `JSX.SelectHTMLAttributes`
    narrows `value` to `string | number`, so both spread onto `<input>`/`<select>` on every
    supported Preact.
  - Ref parameters use the newly exported `RefObject` (`{ current: T | null }`), which accepts
    Preact 11's `useRef(null)`.
  - Overlay, table, and visually hidden lengths are written in `px`, because Preact 11 no longer
    appends units.
  - Slider thumbs keep the `--slider-thumb-percent` custom property alongside their position.
  - Token fields listen to lowercase composition events, so IME input also commits on Preact 10 in
    real browsers.

- [#19](https://github.com/JoviDeCroock/preact-a11y/pull/19) [`dbb68c6`](https://github.com/JoviDeCroock/preact-a11y/commit/dbb68c65f0b9e7a93360ee6fcc87a4588a7115cd) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - - `NumberField` with `commitBehavior="validate"` and native validation blocks implicit form
  submission when Enter commits an out-of-range value.

  - Collections no longer run actions or selection while an IME is composing, and activate once
    per key press instead of on every repeated keydown.
  - Components chain user event handlers (such as `onClick` and `onKeyDown`) with their own
    handling instead of replacing them, and hooks no longer overwrite user props with `undefined`.
  - A tooltip whose trigger unmounts during the warmup delay no longer opens afterwards.

- [#19](https://github.com/JoviDeCroock/preact-a11y/pull/19) [`9ceccd6`](https://github.com/JoviDeCroock/preact-a11y/commit/9ceccd640cf368fa76cf4aae3ac087b4698f0347) Thanks [@JoviDeCroock](https://github.com/JoviDeCroock)! - Make the package side-effect free at import time, so bundlers drop everything you don't use. The CSS transition listeners used by `focusSafely` now start with the modality tracker instead of at import, and module-level contexts, sets and selectors are annotated or precomputed. Importing a single small hook such as `useId` now costs about 0.3 KB gzipped instead of about 2 KB.
