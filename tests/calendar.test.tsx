import { act, fireEvent, render, screen, within } from '@testing-library/preact';
import { useRef, useState } from 'preact/hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../src';
import {
  useCalendar,
  useCalendarCell,
  useCalendarGrid,
  useCalendarHeading,
  useCalendarMonthPicker,
  useCalendarYearPicker,
  useRangeCalendar,
  type AriaCalendarGridProps,
  type AriaCalendarProps,
  type AriaRangeCalendarProps,
  type CalendarDate,
  type CalendarRange,
  type CalendarState,
} from '../src/date/calendar';

const d = (year: number, month: number, day: number): CalendarDate => ({ year, month, day });
const dateKey = (date: CalendarDate) =>
  `${date.year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`;

function monthRange(date: CalendarDate, months = 1): CalendarRange {
  const end = new Date(Date.UTC(date.year, date.month - 1 + months, 0));
  return {
    start: d(date.year, date.month, 1),
    end: d(end.getUTCFullYear(), end.getUTCMonth() + 1, end.getUTCDate()),
  };
}

function Cell({
  date,
  state,
  monthStart,
}: {
  date: CalendarDate;
  state: CalendarState;
  monthStart: CalendarDate;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const isOutsideMonth = date.month !== monthStart.month || date.year !== monthStart.year;
  const aria = useCalendarCell({ date, isOutsideMonth }, state, ref);
  return (
    <td {...aria.cellProps}>
      <button
        {...aria.buttonProps}
        data-selection-start={aria.isSelectionStart || undefined}
        data-selection-end={aria.isSelectionEnd || undefined}
        data-unavailable={aria.isUnavailable || undefined}
        ref={ref}
      >
        {aria.formattedDate}
      </button>
    </td>
  );
}

function Grid({
  state,
  offset = 0,
  ...props
}: AriaCalendarGridProps & { state: CalendarState; offset?: number }) {
  const index = state.visibleRange.start.year * 12 + state.visibleRange.start.month - 1 + offset;
  const monthStart = d(Math.floor(index / 12), (index % 12) + 1, 1);
  const isMonthView = state.visibleRange.start.day === 1;
  const grid = useCalendarGrid(
    isMonthView ? { ...props, startDate: monthStart, endDate: monthRange(monthStart).end } : props,
    state,
  );
  return (
    <table {...grid.gridProps}>
      <thead {...grid.headerProps}>
        <tr>
          {grid.weekDays.map((day, column) => (
            <th key={column}>{day}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: grid.weeksInMonth }, (_, week) => (
          <tr key={week}>
            {grid.getDatesInWeek(week).map((date) => (
              <Cell
                date={date}
                key={dateKey(date)}
                monthStart={isMonthView ? monthStart : date}
                state={state}
              />
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface FixtureProps extends AriaCalendarProps {
  defaultValue?: CalendarDate | null;
  focused?: CalendarDate;
  range?: CalendarRange;
  months?: number;
  unavailable?: (date: CalendarDate) => boolean;
  disabledDates?: (date: CalendarDate) => boolean;
  invalid?: boolean;
  grid?: AriaCalendarGridProps;
  noVisibleRangeSetter?: boolean;
}

function Calendar({
  defaultValue = d(2026, 8, 15),
  focused,
  range,
  months = 1,
  unavailable,
  disabledDates,
  invalid,
  grid,
  noVisibleRangeSetter,
  ...props
}: FixtureProps) {
  const initial = focused ?? defaultValue ?? d(2026, 8, 15);
  const [focusedDate, setFocusedDate] = useState(initial);
  const [visibleRange, setVisibleRange] = useState(range ?? monthRange(initial, months));
  const [value, setValue] = useState<CalendarDate | null>(defaultValue);
  const state: CalendarState = {
    focusedDate,
    visibleRange,
    selectedDates: value ? [value] : [],
    isInvalid: invalid,
    setFocusedDate,
    setVisibleRange: noVisibleRangeSetter ? undefined : setVisibleRange,
    selectDate: setValue,
    isDateUnavailable: unavailable,
    isDateDisabled: disabledDates,
  };
  const calendar = useCalendar({ 'aria-label': 'Event', ...props }, state);
  const heading = useCalendarHeading();
  return (
    <div {...calendar.calendarProps}>
      <h2 {...heading.headingProps}>{calendar.title}</h2>
      <button {...calendar.prevButtonProps}>‹</button>
      <button {...calendar.nextButtonProps}>›</button>
      {Array.from({ length: months }, (_, offset) => (
        <Grid key={offset} offset={offset} state={state} {...grid} />
      ))}
      {invalid && <p {...calendar.errorMessageProps}>{props.errorMessage}</p>}
      <output data-testid="value">{value ? dateKey(value) : 'none'}</output>
      <output data-testid="focused">{dateKey(focusedDate)}</output>
      <output data-testid="visible">
        {dateKey(visibleRange.start)}/{dateKey(visibleRange.end)}
      </output>
    </div>
  );
}

function RangeCalendar({
  defaultValue = null,
  focused = d(2026, 8, 10),
  ...props
}: AriaRangeCalendarProps & { defaultValue?: CalendarRange | null; focused?: CalendarDate }) {
  const ref = useRef<HTMLDivElement>(null);
  const [focusedDate, setFocusedDate] = useState(focused);
  const [visibleRange, setVisibleRange] = useState(monthRange(focused));
  const [value, setValue] = useState<CalendarRange | null>(defaultValue);
  const [anchorDate, setAnchorDate] = useState<CalendarDate | null>(null);
  const [hovered, setHovered] = useState<CalendarDate | null>(null);
  const make = (a: CalendarDate, b: CalendarDate): CalendarRange =>
    dateKey(a) <= dateKey(b) ? { start: a, end: b } : { start: b, end: a };
  const state: CalendarState = {
    focusedDate,
    visibleRange,
    setFocusedDate,
    setVisibleRange,
    anchorDate,
    setAnchorDate: (date) => {
      setAnchorDate(date);
      setHovered(null);
    },
    highlightedRange: anchorDate ? make(anchorDate, hovered ?? focusedDate) : value,
    highlightDate: setHovered,
    selectDate(date) {
      if (!anchorDate) {
        setAnchorDate(date);
        setHovered(date);
      } else {
        setValue(make(anchorDate, date));
        setAnchorDate(null);
        setHovered(null);
      }
    },
  };
  const calendar = useRangeCalendar({ 'aria-label': 'Trip', ...props }, state, ref);
  return (
    <>
      <div {...calendar.calendarProps} ref={ref}>
        <button {...calendar.prevButtonProps}>‹</button>
        <button {...calendar.nextButtonProps}>›</button>
        <Grid state={state} />
      </div>
      <button>outside</button>
      <output data-testid="range">
        {value ? `${dateKey(value.start)}..${dateKey(value.end)}` : 'none'}
      </output>
      <output data-testid="anchor">{anchorDate ? dateKey(anchorDate) : 'none'}</output>
    </>
  );
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function cell(day: number, month = 'August', year = 2026) {
  const element = document.querySelector<HTMLElement>(
    `[data-date="${dateKey(d(year, MONTHS.indexOf(month) + 1, day))}"]`,
  );
  if (!element) throw new Error(`No cell for ${month} ${day}, ${year}`);
  return element;
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

async function press(key: string, init: Partial<KeyboardEventInit> = {}) {
  fireEvent.keyDown(document.activeElement!, { key, ...init });
  await flush();
}

function focusCell(element: HTMLElement) {
  act(() => element.focus());
}

function mouseClick(element: HTMLElement) {
  fireEvent.pointerDown(element, { pointerId: 1, pointerType: 'mouse' });
  fireEvent.pointerUp(element, { pointerId: 1, pointerType: 'mouse' });
  fireEvent.click(element, { detail: 1 });
}

afterEach(() => {
  vi.useRealTimers();
});

describe('useCalendar', () => {
  it('labels the calendar, grid, and cells', () => {
    render(<Calendar />);
    expect(screen.getByRole('group', { name: 'Event, August 2026' })).toBeInTheDocument();
    const grid = screen.getByRole('grid', { name: 'Event, August 2026' });
    expect(grid).not.toHaveAttribute('aria-readonly');
    expect(grid).not.toHaveAttribute('aria-multiselectable');
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('August 2026');
    expect(screen.getByRole('heading')).not.toHaveAttribute('aria-live');
    expect([...grid.querySelectorAll('th')].map((th) => th.textContent)).toEqual([
      'Sun',
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
    ]);
    expect(within(grid).getAllByRole('row')).toHaveLength(6);

    const selected = cell(15);
    expect(selected).toHaveAccessibleName('Saturday, August 15, 2026 selected');
    expect(selected).toHaveTextContent('15');
    expect(selected).toHaveAttribute('tabindex', '0');
    expect(selected.closest('td')).toHaveAttribute('aria-selected', 'true');
    expect(cell(16)).toHaveAttribute('tabindex', '-1');
    expect(cell(16).closest('td')).not.toHaveAttribute('aria-selected');
    expect(cell(16)).toHaveAccessibleName('Sunday, August 16, 2026');
  });

  it('disables dates outside the month and removes them from the tab order', () => {
    render(<Calendar />);
    const july = cell(31, 'July');
    expect(july).toHaveAttribute('aria-disabled', 'true');
    expect(july).not.toHaveAttribute('tabindex');
    fireEvent.click(july);
    expect(screen.getByTestId('value')).toHaveTextContent('2026-08-15');
  });

  it('labels today', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 7, 20, 12));
    render(<Calendar />);
    expect(cell(20)).toHaveAccessibleName('Today, Thursday, August 20, 2026');
    expect(cell(20)).toHaveAttribute('aria-current', 'date');
    fireEvent.click(cell(20));
    expect(cell(20)).toHaveAccessibleName('Today, Thursday, August 20, 2026 selected');
  });

  it('selects with click, Enter, and Space', async () => {
    render(<Calendar />);
    fireEvent.click(cell(3));
    expect(screen.getByTestId('value')).toHaveTextContent('2026-08-03');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-08-03');
    focusCell(cell(3));
    await press('ArrowRight');
    await press('Enter');
    expect(screen.getByTestId('value')).toHaveTextContent('2026-08-04');
    await press('ArrowRight');
    await press(' ');
    expect(screen.getByTestId('value')).toHaveTextContent('2026-08-05');
  });

  it('moves focus with arrow keys and pages across month boundaries', async () => {
    render(<Calendar focused={d(2026, 8, 31)} />);
    focusCell(cell(31));
    await press('ArrowRight');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-09-01');
    expect(screen.getByTestId('visible')).toHaveTextContent('2026-09-01/2026-09-30');
    expect(screen.getByRole('grid')).toHaveAccessibleName('Event, September 2026');
    expect(cell(1, 'September')).toHaveFocus();
    await press('ArrowLeft');
    expect(cell(31)).toHaveFocus();
    expect(screen.getByTestId('visible')).toHaveTextContent('2026-08-01/2026-08-31');
    await press('ArrowUp');
    expect(cell(24)).toHaveFocus();
    await press('ArrowDown');
    expect(cell(31)).toHaveFocus();
  });

  it('pages by month with PageUp/PageDown and by year with Shift', async () => {
    render(<Calendar />);
    focusCell(cell(15));
    await press('PageDown');
    expect(cell(15, 'September')).toHaveFocus();
    await press('PageUp');
    await press('PageUp');
    expect(cell(15, 'July')).toHaveFocus();
    await press('PageDown', { shiftKey: true });
    expect(cell(15, 'July', 2027)).toHaveFocus();
    expect(screen.getByRole('grid')).toHaveAccessibleName('Event, July 2027');
    await press('PageUp', { shiftKey: true });
    expect(cell(15, 'July')).toHaveFocus();
  });

  it('clamps the day when paging into a shorter month', async () => {
    render(<Calendar focused={d(2026, 1, 31)} defaultValue={null} />);
    focusCell(cell(31, 'January'));
    await press('PageDown');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-02-28');
  });

  it('moves to the start and end of the month with Home and End', async () => {
    render(<Calendar />);
    focusCell(cell(15));
    await press('End');
    expect(cell(31)).toHaveFocus();
    await press('Home');
    expect(cell(1)).toHaveFocus();
  });

  it('reverses horizontal arrows in RTL locales', async () => {
    render(
      <I18nProvider locale="he-IL">
        <Calendar />
      </I18nProvider>,
    );
    const button = document.querySelector<HTMLElement>('[data-date="2026-08-15"]')!;
    focusCell(button);
    await press('ArrowRight');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-08-14');
    await press('ArrowLeft');
    await press('ArrowLeft');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-08-16');
  });

  it('keeps focus within min and max and disables out-of-range dates', async () => {
    render(<Calendar minValue={d(2026, 8, 10)} maxValue={d(2026, 8, 20)} />);
    expect(cell(9)).toHaveAttribute('aria-disabled', 'true');
    expect(cell(9)).not.toHaveAttribute('tabindex');
    expect(cell(10)).toHaveAccessibleName('Monday, August 10, 2026, First available date');
    expect(cell(20)).toHaveAccessibleName('Thursday, August 20, 2026, Last available date');
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
    fireEvent.click(cell(21));
    expect(screen.getByTestId('value')).toHaveTextContent('2026-08-15');
    focusCell(cell(15));
    await press('PageDown');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-08-20');
    await press('PageUp');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-08-10');
    await press('ArrowLeft');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-08-10');
  });

  it('reads min/max from the state as well as props', () => {
    function StateBounds() {
      const [focusedDate, setFocusedDate] = useState(d(2026, 8, 15));
      const state: CalendarState = {
        focusedDate,
        visibleRange: monthRange(focusedDate),
        setFocusedDate,
        selectDate: () => {},
        minValue: d(2026, 8, 12),
      };
      const calendar = useCalendar({}, state);
      return (
        <div {...calendar.calendarProps}>
          <button {...calendar.prevButtonProps}>‹</button>
          <Grid state={state} />
        </div>
      );
    }
    render(<StateBounds />);
    expect(cell(11)).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled();
    expect(screen.getByRole('group')).toHaveAccessibleName('August 2026');
  });

  it('keeps unavailable dates focusable but not selectable', async () => {
    render(<Calendar unavailable={(date) => date.day === 16} />);
    const unavailable = cell(16);
    expect(unavailable).toHaveAttribute('aria-disabled', 'true');
    expect(unavailable).toHaveAttribute('tabindex', '-1');
    expect(unavailable).toHaveAttribute('data-unavailable');
    fireEvent.click(unavailable);
    expect(screen.getByTestId('value')).toHaveTextContent('2026-08-15');
    focusCell(cell(15));
    await press('ArrowRight');
    expect(unavailable).toHaveFocus();
    await press('Enter');
    expect(screen.getByTestId('value')).toHaveTextContent('2026-08-15');
  });

  it('lets keyboard focus pass through disabled dates', async () => {
    render(<Calendar disabledDates={(date) => date.day === 16} />);
    focusCell(cell(15));
    await press('ArrowRight');
    expect(cell(16)).toHaveFocus();
    expect(cell(16)).toHaveAttribute('aria-disabled', 'true');
    await press('ArrowRight');
    expect(cell(17)).toHaveFocus();
  });

  it('allows navigation but not selection when read only', async () => {
    render(<Calendar isReadOnly />);
    expect(screen.getByRole('grid')).toHaveAttribute('aria-readonly', 'true');
    expect(screen.getByRole('group')).toHaveAttribute('aria-readonly', 'true');
    expect(screen.getByRole('button', { name: 'Next month' })).not.toBeDisabled();
    fireEvent.pointerDown(cell(3), { pointerId: 1 });
    fireEvent.click(cell(3));
    expect(screen.getByTestId('value')).toHaveTextContent('2026-08-15');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-08-03');
    focusCell(cell(3));
    await press('ArrowRight');
    await press('Enter');
    expect(screen.getByTestId('value')).toHaveTextContent('2026-08-15');
  });

  it('disables everything when disabled', () => {
    render(<Calendar isDisabled />);
    expect(screen.getByRole('group')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('grid')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled();
    expect(cell(15)).not.toHaveAttribute('tabindex');
    fireEvent.click(cell(3));
    expect(screen.getByTestId('value')).toHaveTextContent('2026-08-15');
  });

  it('pages with the previous and next buttons and announces the new month', () => {
    render(<Calendar />);
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByTestId('visible')).toHaveTextContent('2026-09-01/2026-09-30');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-09-15');
    expect(document.querySelector('[data-preact-a11y-announcer]')).toHaveTextContent(
      'September 2026',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByTestId('visible')).toHaveTextContent('2026-07-01/2026-07-31');
  });

  it('announces selection changes', () => {
    render(<Calendar />);
    fireEvent.click(cell(4));
    expect(document.querySelector('[data-preact-a11y-announcer]')).toHaveTextContent(
      'Selected Date: Tuesday, August 4, 2026',
    );
  });

  it('pages multi-month calendars by the visible duration or a single month', () => {
    const { unmount } = render(<Calendar months={2} />);
    expect(screen.getByRole('heading')).toHaveTextContent('August – September 2026');
    expect(screen.getByRole('group')).toHaveAccessibleName('Event, August to September 2026');
    expect(screen.getAllByRole('grid').map((grid) => grid.getAttribute('aria-label'))).toEqual([
      'Event, August 2026',
      'Event, September 2026',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByTestId('visible')).toHaveTextContent('2026-10-01/2026-11-30');
    unmount();

    render(<Calendar months={2} pageBehavior="single" />);
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByTestId('visible')).toHaveTextContent('2026-09-01/2026-10-31');
  });

  it('moves focus into the grid when a focused page button becomes disabled', async () => {
    render(<Calendar maxValue={d(2026, 9, 30)} />);
    const next = screen.getByRole('button', { name: 'Next month' });
    act(() => next.focus());
    fireEvent.click(next);
    await flush();
    expect(next).toBeDisabled();
    expect(cell(15, 'September')).toHaveFocus();
  });

  it('marks invalid selections and links the error message', () => {
    render(<Calendar invalid errorMessage="Pick a weekday" />);
    const selected = cell(15);
    expect(selected).toHaveAttribute('aria-invalid', 'true');
    expect(selected.closest('td')).toHaveAttribute('aria-invalid', 'true');
    expect(selected).toHaveAccessibleDescription('Pick a weekday');
    expect(screen.getByRole('group')).toHaveAccessibleDescription('Pick a weekday');
  });

  it('honors firstDayOfWeek and locale week starts', () => {
    const { unmount } = render(<Calendar grid={{ firstDayOfWeek: 'mon' }} />);
    expect(document.querySelector('th')).toHaveTextContent('Mon');
    // August 2026 starts on Saturday, so a Monday-first grid starts on July 27.
    expect(screen.getAllByRole('gridcell')[0]!.querySelector('button')).toHaveAttribute(
      'data-date',
      '2026-07-27',
    );
    unmount();

    const { unmount: unmountGb } = render(
      <I18nProvider locale="en-GB">
        <Calendar />
      </I18nProvider>,
    );
    expect(document.querySelector('th')).toHaveTextContent('Mon');
    unmountGb();

    render(<Calendar grid={{ firstDayOfWeek: 6, weekdayStyle: 'long' }} />);
    expect(document.querySelector('th')).toHaveTextContent('Saturday');
  });

  it('navigates week views by week and month', async () => {
    render(
      <Calendar focused={d(2026, 8, 12)} range={{ start: d(2026, 8, 9), end: d(2026, 8, 15) }} />,
    );
    expect(screen.getByRole('heading')).toHaveTextContent('August 9 – 15, 2026');
    expect(screen.getByRole('grid')).toHaveAccessibleName('Event, August 9 to 15, 2026');
    focusCell(cell(12));
    await press('Home');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-08-09');
    await press('End');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-08-15');
    await press('ArrowRight');
    expect(screen.getByTestId('visible')).toHaveTextContent('2026-08-16/2026-08-22');
    await press('PageDown');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-08-23');
    await press('PageUp', { shiftKey: true });
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-07-23');
    expect(screen.getByTestId('visible')).toHaveTextContent('2026-07-19/2026-07-25');
    await press('ArrowUp');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-07-16');
    expect(screen.getByTestId('visible')).toHaveTextContent('2026-07-12/2026-07-18');
    await press('PageDown', { shiftKey: true });
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-08-16');
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByTestId('visible')).toHaveTextContent('2026-08-23/2026-08-29');
  });

  it('navigates day views by page', async () => {
    render(
      <Calendar focused={d(2026, 8, 11)} range={{ start: d(2026, 8, 10), end: d(2026, 8, 12) }} />,
    );
    focusCell(cell(11));
    await press('ArrowDown');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-08-14');
    expect(screen.getByTestId('visible')).toHaveTextContent('2026-08-14/2026-08-16');
    await press('ArrowUp');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-08-11');
    expect(screen.getByTestId('visible')).toHaveTextContent('2026-08-09/2026-08-11');
    await press('Home');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-08-09');
    await press('End');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-08-11');
    await press('PageDown');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-08-14');
    await press('Tab');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-08-14');
  });

  it('still moves the focused date when the visible range is not controlled', async () => {
    render(<Calendar focused={d(2026, 8, 31)} noVisibleRangeSetter />);
    focusCell(cell(31));
    await press('ArrowRight');
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-09-01');
    expect(screen.getByTestId('visible')).toHaveTextContent('2026-08-01/2026-08-31');
  });
});

describe('useRangeCalendar', () => {
  it('marks the grid multiselectable', () => {
    render(<RangeCalendar />);
    expect(screen.getByRole('grid')).toHaveAttribute('aria-multiselectable', 'true');
    expect(screen.getByRole('group')).toHaveAccessibleName('Trip, August 2026');
  });

  it('selects a range with the keyboard and announces it', async () => {
    render(<RangeCalendar />);
    focusCell(cell(10));
    await flush();
    expect(cell(10)).toHaveAccessibleDescription('Click to start selecting date range');
    await press('Enter');
    expect(screen.getByTestId('anchor')).toHaveTextContent('2026-08-10');
    // Focus advances by a day so the in-progress range is visible.
    expect(cell(11)).toHaveFocus();
    expect(cell(11)).toHaveAccessibleDescription('Click to finish selecting date range');
    await press('ArrowRight');
    expect(cell(12).closest('td')).toHaveAttribute('aria-selected', 'true');
    expect(cell(11).closest('td')).toHaveAttribute('aria-selected', 'true');
    await press('Enter');
    expect(screen.getByTestId('range')).toHaveTextContent('2026-08-10..2026-08-12');
    expect(cell(10)).toHaveAccessibleName(
      'Selected Range: Monday, August 10 to Wednesday, August 12, 2026, Monday, August 10, 2026 selected',
    );
    expect(cell(10)).toHaveAttribute('data-selection-start');
    expect(cell(12)).toHaveAttribute('data-selection-end');
    expect(document.querySelector('[data-preact-a11y-announcer]')).toHaveTextContent(
      'Selected Range: Monday, August 10 to Wednesday, August 12, 2026',
    );
  });

  it('cancels an in-progress selection with Escape', async () => {
    render(<RangeCalendar />);
    focusCell(cell(10));
    await press('Enter');
    await press('Escape');
    expect(screen.getByTestId('anchor')).toHaveTextContent('none');
    expect(screen.getByTestId('range')).toHaveTextContent('none');
    await press('Escape');
    expect(screen.getByTestId('anchor')).toHaveTextContent('none');
  });

  it('selects a range by dragging with a mouse', () => {
    render(<RangeCalendar />);
    fireEvent.pointerDown(cell(5), { pointerId: 1, pointerType: 'mouse' });
    expect(screen.getByTestId('anchor')).toHaveTextContent('2026-08-05');
    fireEvent.pointerEnter(cell(6), { pointerId: 1, pointerType: 'mouse' });
    fireEvent.pointerEnter(cell(8), { pointerId: 1, pointerType: 'mouse' });
    expect(cell(7).closest('td')).toHaveAttribute('aria-selected', 'true');
    fireEvent.pointerUp(cell(8), { pointerId: 1, pointerType: 'mouse' });
    fireEvent.click(cell(8), { detail: 1 });
    expect(screen.getByTestId('range')).toHaveTextContent('2026-08-05..2026-08-08');
    expect(screen.getByTestId('anchor')).toHaveTextContent('none');
  });

  it('selects a range with two clicks', () => {
    render(<RangeCalendar />);
    mouseClick(cell(20));
    expect(screen.getByTestId('anchor')).toHaveTextContent('2026-08-20');
    fireEvent.pointerEnter(cell(17), { pointerType: 'mouse' });
    mouseClick(cell(17));
    expect(screen.getByTestId('range')).toHaveTextContent('2026-08-17..2026-08-20');
  });

  it('adjusts an existing range by dragging one of its ends', () => {
    render(<RangeCalendar defaultValue={{ start: d(2026, 8, 10), end: d(2026, 8, 12) }} />);
    fireEvent.pointerDown(cell(12), { pointerId: 1, pointerType: 'mouse' });
    expect(screen.getByTestId('anchor')).toHaveTextContent('2026-08-10');
    fireEvent.pointerEnter(cell(14), { pointerType: 'mouse' });
    fireEvent.pointerUp(cell(14), { pointerId: 1, pointerType: 'mouse' });
    expect(screen.getByTestId('range')).toHaveTextContent('2026-08-10..2026-08-14');

    // Pressing and releasing a boundary starts a new selection from it.
    fireEvent.pointerDown(cell(10), { pointerId: 2, pointerType: 'mouse' });
    fireEvent.pointerUp(cell(10), { pointerId: 2, pointerType: 'mouse' });
    expect(screen.getByTestId('anchor')).toHaveTextContent('2026-08-10');
  });

  it('selects on touch release without starting a drag on touch down', () => {
    render(<RangeCalendar />);
    fireEvent.pointerDown(cell(3), { pointerId: 1, pointerType: 'touch' });
    expect(screen.getByTestId('anchor')).toHaveTextContent('none');
    fireEvent.pointerUp(cell(3), { pointerId: 1, pointerType: 'touch' });
    expect(screen.getByTestId('anchor')).toHaveTextContent('2026-08-03');
    fireEvent.pointerEnter(cell(4), { pointerType: 'touch' });
    fireEvent.pointerDown(cell(6), { pointerId: 2, pointerType: 'touch' });
    fireEvent.pointerUp(cell(6), { pointerId: 2, pointerType: 'touch' });
    expect(screen.getByTestId('range')).toHaveTextContent('2026-08-03..2026-08-06');
  });

  it('selects on virtual clicks from assistive technology', () => {
    render(<RangeCalendar />);
    fireEvent.click(cell(3), { detail: 0 });
    fireEvent.click(cell(9), { detail: 0 });
    expect(screen.getByTestId('range')).toHaveTextContent('2026-08-03..2026-08-09');
  });

  it('commits the highlighted range when the pointer is released outside', () => {
    render(<RangeCalendar />);
    act(() => cell(5).focus());
    fireEvent.pointerDown(cell(5), { pointerId: 1, pointerType: 'mouse' });
    fireEvent.pointerEnter(cell(9), { pointerType: 'mouse' });
    fireEvent.pointerUp(document.body, { pointerId: 1 });
    expect(screen.getByTestId('range')).toHaveTextContent('2026-08-05..2026-08-09');
  });

  it('resets or commits when focus leaves mid-selection', async () => {
    const { unmount } = render(<RangeCalendar commitBehavior="reset" />);
    focusCell(cell(10));
    await press('Enter');
    act(() => screen.getByRole('button', { name: 'outside' }).focus());
    expect(screen.getByTestId('anchor')).toHaveTextContent('none');
    expect(screen.getByTestId('range')).toHaveTextContent('none');
    unmount();

    render(<RangeCalendar />);
    focusCell(cell(10));
    await press('Enter');
    await press('ArrowRight');
    act(() => screen.getByRole('button', { name: 'outside' }).focus());
    expect(screen.getByTestId('range')).toHaveTextContent('2026-08-10..2026-08-12');
  });
});

describe('calendar month and year pickers', () => {
  function Pickers(props: { min?: CalendarDate; max?: CalendarDate; minYear?: number }) {
    const [focusedDate, setFocusedDate] = useState(d(2026, 8, 15));
    const [visibleRange, setVisibleRange] = useState(monthRange(focusedDate));
    const state: CalendarState = {
      focusedDate,
      visibleRange,
      setFocusedDate,
      setVisibleRange,
      selectDate: () => {},
      minValue: props.min,
      maxValue: props.max,
    };
    const months = useCalendarMonthPicker({}, state);
    const years = useCalendarYearPicker({ minYear: props.minYear }, state);
    return (
      <>
        <div {...months.gridProps}>
          {months.items.map((item) => (
            <button key={item.key} {...item.buttonProps}>
              {item.label}
            </button>
          ))}
        </div>
        <div {...years.gridProps}>
          {years.items.map((item) => (
            <button key={item.key} {...item.buttonProps}>
              {item.label}
            </button>
          ))}
        </div>
        <output data-testid="visible">{dateKey(visibleRange.start)}</output>
        <output data-testid="focused">{dateKey(focusedDate)}</output>
      </>
    );
  }

  it('jumps the visible range to the chosen month and year', () => {
    render(<Pickers />);
    const months = screen.getByRole('grid', { name: 'Choose month' });
    expect(within(months).getAllByRole('button')).toHaveLength(12);
    expect(within(months).getByRole('button', { name: 'August' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(within(months).getByRole('button', { name: 'February' }));
    expect(screen.getByTestId('focused')).toHaveTextContent('2026-02-15');
    expect(screen.getByTestId('visible')).toHaveTextContent('2026-02-01');
    const years = screen.getByRole('grid', { name: 'Choose year' });
    expect(within(years).getAllByRole('button')).toHaveLength(21);
    fireEvent.click(within(years).getByRole('button', { name: '2030' }));
    expect(screen.getByTestId('focused')).toHaveTextContent('2030-02-15');
  });

  it('disables months and years outside min/max', () => {
    render(<Pickers min={d(2026, 3, 10)} max={d(2027, 2, 1)} minYear={2025} />);
    expect(screen.getByRole('button', { name: 'February' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'March' })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: '2025' })).toBeDisabled();
    expect(screen.getAllByRole('button', { name: /^20\d\d$/ })).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: '2027' }));
    expect(screen.getByTestId('focused')).toHaveTextContent('2027-02-01');
  });
});
