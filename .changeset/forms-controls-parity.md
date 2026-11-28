---
'preact-a11y': minor
---

Bring form fields and controls to React Aria parity.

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
