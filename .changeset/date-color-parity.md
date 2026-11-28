---
'preact-a11y': minor
---

Bring date, calendar, and color hooks closer to React Aria.

- Calendars honor `minValue`/`maxValue`, `isDisabled`/`isReadOnly`, `pageBehavior`, `firstDayOfWeek` (locale-aware by default), Shift+Page year paging, per-duration Home/End, unavailable dates that stay focusable, range selection by keyboard, click and pointer drag, and announce visible-range and selection changes.
- Date segments follow React Aria typing auto-advance, wrap on arrows, support Page/Home/End, Backspace digit deletion, localized segment names and AM/PM typing; date fields render a hidden form input (`name`, `form`) and expose `isInvalid`.
- Date pickers wire `Alt+ArrowDown`, Escape focus return, labelled calendar buttons and forward calendar constraints.
- Color: `parseColor` and `colorToString` handle hex/rgb/hsl/hsb with alpha, plus channel ranges, color naming, 2D slider semantics for `ColorArea`, ring hit-testing for `ColorWheel`, and form names on color inputs.
- Adds `Calendar`, `RangeCalendar`, `ColorSwatch`, `ColorSlider`, `ColorArea`, `ColorWheel` and `ColorField` components.
