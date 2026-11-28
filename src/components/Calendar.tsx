import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import {
  useCalendar,
  useCalendarCell,
  useCalendarGrid,
  useCalendarHeading,
  useRangeCalendar,
  type AriaCalendarProps,
  type AriaRangeCalendarProps,
  type CalendarDate,
  type CalendarRange,
  type CalendarState,
  type DayOfWeek,
} from '../date/calendar';
import { addMonths, compareDates, endOfMonth, startOfMonth, today } from '../date/dateUtils';

interface CalendarViewProps {
  /** Number of months displayed side by side. */
  visibleMonths?: number;
  firstDayOfWeek?: DayOfWeek | number;
  weekdayStyle?: 'long' | 'short' | 'narrow';
  isDateUnavailable?: (date: CalendarDate) => boolean;
  defaultFocusedValue?: CalendarDate;
  className?: string;
  renderCell?: (date: CalendarDate, formattedDate: string) => ComponentChildren;
}

function makeRange(a: CalendarDate, b: CalendarDate): CalendarRange {
  return compareDates(a, b) <= 0 ? { start: a, end: b } : { start: b, end: a };
}

function visibleFor(date: CalendarDate, months: number): CalendarRange {
  const start = startOfMonth(date);
  return { start, end: endOfMonth(addMonths(start, months - 1)) };
}

function CalendarCell({
  date,
  state,
  month,
  renderCell,
}: {
  date: CalendarDate;
  state: CalendarState;
  month: CalendarDate;
  renderCell?: CalendarViewProps['renderCell'];
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const isOutsideMonth = date.month !== month.month || date.year !== month.year;
  const cell = useCalendarCell({ date, isOutsideMonth }, state, ref);
  return (
    <td {...cell.cellProps}>
      <button
        {...cell.buttonProps}
        data-disabled={cell.isDisabled || undefined}
        data-focused={cell.isFocused || undefined}
        data-invalid={cell.isInvalid || undefined}
        data-outside-month={isOutsideMonth || undefined}
        data-pressed={cell.isPressed || undefined}
        data-selected={cell.isSelected || undefined}
        data-selection-end={cell.isSelectionEnd || undefined}
        data-selection-start={cell.isSelectionStart || undefined}
        data-unavailable={cell.isUnavailable || undefined}
        hidden={isOutsideMonth || undefined}
        ref={ref}
      >
        {renderCell ? renderCell(date, cell.formattedDate) : cell.formattedDate}
      </button>
    </td>
  );
}

function CalendarGrid({
  state,
  offset,
  firstDayOfWeek,
  weekdayStyle,
  renderCell,
}: {
  state: CalendarState;
  offset: number;
  firstDayOfWeek?: DayOfWeek | number;
  weekdayStyle?: 'long' | 'short' | 'narrow';
  renderCell?: CalendarViewProps['renderCell'];
}) {
  const month = addMonths(state.visibleRange.start, offset);
  const grid = useCalendarGrid(
    { startDate: month, endDate: endOfMonth(month), firstDayOfWeek, weekdayStyle },
    state,
  );
  return (
    <table {...grid.gridProps}>
      <thead {...grid.headerProps}>
        <tr>
          {grid.weekDays.map((day, index) => (
            <th key={index}>{day}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: grid.weeksInMonth }, (_, week) => (
          <tr key={week}>
            {grid.getDatesInWeek(week).map((date) => (
              <CalendarCell
                date={date}
                key={`${date.year}-${date.month}-${date.day}`}
                month={month}
                renderCell={renderCell}
                state={state}
              />
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function CalendarLayout({
  calendar,
  state,
  props,
  rootRef,
}: {
  calendar: ReturnType<typeof useCalendar>;
  state: CalendarState;
  props: CalendarViewProps & { errorMessage?: ComponentChildren; isInvalid?: boolean };
  rootRef?: { current: HTMLDivElement | null };
}) {
  const heading = useCalendarHeading();
  const months = props.visibleMonths ?? 1;
  return (
    <div
      {...calendar.calendarProps}
      className={props.className}
      data-disabled={state.isDisabled || undefined}
      data-invalid={state.isInvalid || undefined}
      ref={rootRef}
    >
      <header>
        <button {...calendar.prevButtonProps} data-slot="previous">
          ‹
        </button>
        <h2 {...heading.headingProps}>{calendar.title}</h2>
        <button {...calendar.nextButtonProps} data-slot="next">
          ›
        </button>
      </header>
      {Array.from({ length: months }, (_, offset) => (
        <CalendarGrid
          firstDayOfWeek={props.firstDayOfWeek}
          key={offset}
          offset={offset}
          renderCell={props.renderCell}
          state={state}
          weekdayStyle={props.weekdayStyle}
        />
      ))}
      {state.isInvalid && props.errorMessage != null && (
        <div {...calendar.errorMessageProps} data-slot="errorMessage">
          {props.errorMessage}
        </div>
      )}
    </div>
  );
}

export interface CalendarProps extends AriaCalendarProps, CalendarViewProps {
  value?: CalendarDate | null;
  defaultValue?: CalendarDate | null;
  onChange?: (value: CalendarDate) => void;
}

/** A month calendar for selecting a single date, with keyboard grid navigation. */
export function Calendar({
  value,
  defaultValue = null,
  onChange,
  visibleMonths = 1,
  isDateUnavailable,
  defaultFocusedValue,
  ...props
}: CalendarProps) {
  const [internal, setInternal] = useState<CalendarDate | null>(defaultValue);
  const selected = value !== undefined ? value : internal;
  const [focusedDate, setFocusedDate] = useState(() => selected ?? defaultFocusedValue ?? today());
  const [visibleRange, setVisibleRange] = useState(() => visibleFor(focusedDate, visibleMonths));
  const state: CalendarState = {
    focusedDate,
    visibleRange,
    selectedDates: selected ? [selected] : [],
    isInvalid: props.isInvalid,
    isDisabled: props.isDisabled,
    isReadOnly: props.isReadOnly,
    setFocusedDate,
    setVisibleRange,
    isDateUnavailable,
    selectDate(date) {
      if (value === undefined) setInternal(date);
      onChange?.(date);
    },
  };
  const calendar = useCalendar(props, state);
  return <CalendarLayout calendar={calendar} props={{ ...props, visibleMonths }} state={state} />;
}

export interface RangeCalendarProps extends AriaRangeCalendarProps, CalendarViewProps {
  value?: CalendarRange | null;
  defaultValue?: CalendarRange | null;
  onChange?: (value: CalendarRange) => void;
}

/** A calendar for selecting a contiguous date range by keyboard, click, or drag. */
export function RangeCalendar({
  value,
  defaultValue = null,
  onChange,
  visibleMonths = 1,
  isDateUnavailable,
  defaultFocusedValue,
  ...props
}: RangeCalendarProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [internal, setInternal] = useState<CalendarRange | null>(defaultValue);
  const selected = value !== undefined ? value : internal;
  const [focusedDate, setFocusedDate] = useState(
    () => selected?.start ?? defaultFocusedValue ?? today(),
  );
  const [visibleRange, setVisibleRange] = useState(() => visibleFor(focusedDate, visibleMonths));
  const [anchorDate, setAnchorDate] = useState<CalendarDate | null>(null);
  const [hovered, setHovered] = useState<CalendarDate | null>(null);
  const state: CalendarState = {
    focusedDate,
    visibleRange,
    isInvalid: props.isInvalid,
    isDisabled: props.isDisabled,
    isReadOnly: props.isReadOnly,
    setFocusedDate(date) {
      setFocusedDate(date);
      if (anchorDate) setHovered(date);
    },
    setVisibleRange,
    isDateUnavailable,
    anchorDate,
    setAnchorDate(date) {
      setAnchorDate(date);
      setHovered(null);
    },
    highlightedRange: anchorDate ? makeRange(anchorDate, hovered ?? focusedDate) : selected,
    highlightDate: setHovered,
    selectDate(date) {
      if (!anchorDate) {
        setAnchorDate(date);
        setHovered(date);
        return;
      }
      const range = makeRange(anchorDate, date);
      setAnchorDate(null);
      setHovered(null);
      if (value === undefined) setInternal(range);
      onChange?.(range);
    },
  };
  const calendar = useRangeCalendar(props, state, ref);
  return (
    <CalendarLayout
      calendar={calendar}
      props={{ ...props, visibleMonths }}
      rootRef={ref}
      state={state}
    />
  );
}
