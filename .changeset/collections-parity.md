---
'preact-a11y': minor
---

Collections parity with React Aria (listbox, grid list, tree, tag group, autocomplete):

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
