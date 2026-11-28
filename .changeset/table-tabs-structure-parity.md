---
'preact-a11y': minor
---

Table, tabs, disclosure, navigation, landmark, and feedback parity with React Aria:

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
