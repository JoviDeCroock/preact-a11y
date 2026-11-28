---
'preact-a11y': minor
---

Menu, Select, and ComboBox parity with React Aria:

- `useMenuTrigger`/`MenuTrigger`: `trigger="press" | "longPress" | "contextMenu"`, mouse opens on press start (press-drag-release), Enter/Space/Alt+Arrow keys, localized long-press description, `menuProps` return, focus restore only when focus was in the menu.
- `Menu`/`MenuItem`: `selectionMode` with `menuitemradio`/`menuitemcheckbox` roles, `defaultSelectedKeys`/`onSelectionChange`, `disabledKeys`, `shouldCloseOnSelect` (menu, section, item) with React Aria's close heuristics, `shouldFocusWrap`, item `onAction`, `textValue`, link items (`href`, RouterProvider), hover focus, 1s typeahead with spaces, `renderEmptyState`, `autoFocus={true}`, data-* state attributes.
- New `MenuSection` and `SubmenuTrigger` components; `useSubmenuTrigger` now opens with Enter/Space/ArrowRight (RTL aware), only moves focus on keyboard open, restores focus to activedescendant menus, and keeps submenus open while the pointer moves towards them.
- `useSelect`/`Select`: trigger labelled by value then label, label click focuses the trigger, typeahead and ArrowLeft/Right selection on the closed trigger, description/error message, `isInvalid`, native required validation, form reset, `form`/`autoComplete`, multiple selection (`selectionMode`, `value`/`defaultValue`/`onChange`), controlled open state, Tab closes.
- `useHiddenSelect`/`HiddenSelect`: `form`, `autoComplete`, multiple values, `validationBehavior`, reset and invalid handling, labelled native select.
- `useComboBox`/`ComboBox`: `menuTrigger` (input/focus/manual), button shows all items, Enter/Tab commit, Escape reverts or clears, blur commits or reverts per `allowsCustomValue`, `allowsEmptyCollection`, `formValue`, hidden key input, form reset and native validation, localized button/listbox labels, option-count announcements, no focus wrap by default (`shouldFocusWrap`).
