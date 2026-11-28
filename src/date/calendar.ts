/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { ComponentChildren } from 'preact';
import type {
  JSX,
  RefObject,
  TargetedFocusEvent,
  TargetedKeyboardEvent,
  TargetedMouseEvent,
  TargetedPointerEvent,
} from '../preactTypes';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useLocale } from '../i18n/I18nProvider';
import { useDateFormatter } from '../i18n/formatters';
import { useId } from '../utils/useId';
import {
  addDays,
  addMonths,
  alignEnd,
  alignStart,
  compareDates,
  constrainDate,
  dateKey,
  dayOfWeek,
  endOfMonth,
  endOfWeek,
  getFirstDayOfWeek,
  getVisibleDuration,
  isAfter,
  isBefore,
  isInRange,
  sameDate,
  startOfMonth,
  startOfWeek,
  toUTCDate,
  today,
  type CalendarDate,
  type CalendarRange,
  type DayOfWeek,
  type VisibleDuration,
} from './dateUtils';
import { announce, useDescription } from './liveRegion';

export type { CalendarDate, CalendarRange, DayOfWeek } from './dateUtils';

type WithoutRef<Props> = Omit<Props, 'ref'>;

/**
 * Consumer-owned calendar state. Only the first block of members is required; the optional
 * members unlock min/max constraints, read-only/disabled handling, and range selection.
 */
export interface CalendarState {
  focusedDate: CalendarDate;
  visibleRange: CalendarRange;
  selectedDates?: readonly CalendarDate[];
  isInvalid?: boolean;
  setFocusedDate(date: CalendarDate): void;
  selectDate(date: CalendarDate): void;
  /** Called when keyboard navigation or the page buttons move outside the visible range. */
  setVisibleRange?(range: CalendarRange): void;
  isDateDisabled?(date: CalendarDate): boolean;
  /** Unavailable dates stay focusable but cannot be selected. */
  isDateUnavailable?(date: CalendarDate): boolean;
  minValue?: CalendarDate | null;
  maxValue?: CalendarDate | null;
  isDisabled?: boolean;
  isReadOnly?: boolean;
  /** Range calendars: the first date of an in-progress selection. */
  anchorDate?: CalendarDate | null;
  /** Range calendars: called with `null` to cancel an in-progress selection (Escape). */
  setAnchorDate?(date: CalendarDate | null): void;
  /** Range calendars: the committed range, or the in-progress range while selecting. */
  highlightedRange?: CalendarRange | null;
  /** Range calendars: called on hover/drag and focus moves while a selection is in progress. */
  highlightDate?(date: CalendarDate): void;
}

export interface AriaCalendarProps {
  id?: string;
  label?: ComponentChildren;
  isDisabled?: boolean;
  /** Read-only calendars can still be navigated, but dates cannot be selected. */
  isReadOnly?: boolean;
  isInvalid?: boolean;
  errorMessage?: ComponentChildren;
  /** The earliest selectable and focusable date. Can also be provided on the state. */
  minValue?: CalendarDate | null;
  /** The latest selectable and focusable date. Can also be provided on the state. */
  maxValue?: CalendarDate | null;
  /**
   * How far the previous/next buttons move: by the whole visible range (`visible`, default) or
   * by a single month/week/day (`single`).
   */
  pageBehavior?: 'visible' | 'single';
  /** The first day of the week. Defaults to the locale's convention. */
  firstDayOfWeek?: DayOfWeek | number;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
}

export interface CalendarAria {
  calendarProps: WithoutRef<JSX.HTMLAttributes<HTMLElement>>;
  prevButtonProps: JSX.ButtonHTMLAttributes<HTMLButtonElement>;
  nextButtonProps: JSX.ButtonHTMLAttributes<HTMLButtonElement>;
  /** A description of the visible range for use as a visible title, e.g. `August 2026`. */
  title: string;
  errorMessageProps: WithoutRef<JSX.HTMLAttributes<HTMLElement>>;
}

interface HookData {
  calendarId: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  errorMessageId?: string;
  selectedDescription: string;
  minValue?: CalendarDate | null;
  maxValue?: CalendarDate | null;
  isDisabled?: boolean;
  isReadOnly?: boolean;
  isRange: boolean;
  firstDayOfWeek?: DayOfWeek | number;
}

// Data shared from useCalendar/useRangeCalendar with the grid and cells rendered from the same
// state object, mirroring React Aria's `hookData`.
const hookData = new WeakMap<CalendarState, HookData>();

interface Resolved {
  min?: CalendarDate | null;
  max?: CalendarDate | null;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRange: boolean;
  data?: HookData;
}

function resolve(state: CalendarState): Resolved {
  const data = hookData.get(state);
  return {
    min: state.minValue ?? data?.minValue,
    max: state.maxValue ?? data?.maxValue,
    isDisabled: Boolean(state.isDisabled || data?.isDisabled),
    isReadOnly: Boolean(state.isReadOnly || data?.isReadOnly),
    isRange: Boolean(data?.isRange || state.setAnchorDate || state.highlightDate),
    data,
  };
}

const UTC = 'UTC';

/** Splits a formatted range into "start to end", like React Aria's aria descriptions. */
function formatRangeDescription(formatter: Intl.DateTimeFormat, start: Date, end: Date) {
  const parts = formatter.formatRangeToParts(start, end);
  let separator = -1;
  for (let index = 0; index < parts.length; index++) {
    const part = parts[index]!;
    if (part.source === 'shared' && part.type === 'literal') separator = index;
    else if (part.source === 'endRange') break;
  }
  if (separator < 0) return formatter.format(start);
  let startValue = '';
  let endValue = '';
  parts.forEach((part, index) => {
    if (index < separator) startValue += part.value;
    else if (index > separator) endValue += part.value;
  });
  return `${startValue} to ${endValue}`;
}

function useVisibleRangeDescription(range: CalendarRange, isAria: boolean) {
  const monthFormatter = useDateFormatter({ month: 'long', year: 'numeric', timeZone: UTC });
  const dateFormatter = useDateFormatter({
    month: 'long',
    year: 'numeric',
    day: 'numeric',
    timeZone: UTC,
  });
  const start = toUTCDate(range.start);
  const end = toUTCDate(range.end);
  if (range.start.day === 1 && sameDate(range.end, endOfMonth(range.end))) {
    if (sameDate(range.end, endOfMonth(range.start))) return monthFormatter.format(start);
    return isAria
      ? formatRangeDescription(monthFormatter, start, end)
      : monthFormatter.formatRange(start, end);
  }
  return isAria
    ? formatRangeDescription(dateFormatter, start, end)
    : dateFormatter.formatRange(start, end);
}

function useSelectedDescription(state: CalendarState, isRange: boolean) {
  const formatter = useDateFormatter({
    weekday: 'long',
    month: 'long',
    year: 'numeric',
    day: 'numeric',
    timeZone: UTC,
  });
  const { locale } = useLocale();
  if (state.anchorDate) return '';
  let start: CalendarDate | undefined;
  let end: CalendarDate | undefined;
  if (isRange && state.highlightedRange) ({ start, end } = state.highlightedRange);
  else if (state.selectedDates?.length) {
    start = state.selectedDates[0];
    end = state.selectedDates[state.selectedDates.length - 1];
  }
  if (!start || !end) return '';
  if (sameDate(start, end)) return `Selected Date: ${formatter.format(toUTCDate(start))}`;
  if (isRange) {
    return `Selected Range: ${formatRangeDescription(formatter, toUTCDate(start), toUTCDate(end))}`;
  }
  const dates = state.selectedDates!.map((date) => formatter.format(toUTCDate(date)));
  return `Selected Date: ${new Intl.ListFormat(locale).format(dates)}`;
}

function unitDuration(duration: VisibleDuration): VisibleDuration {
  if ('months' in duration) return { months: 1 };
  if ('weeks' in duration) return { weeks: 1 };
  return { days: 1 };
}

function addDuration(date: CalendarDate, duration: VisibleDuration, direction: 1 | -1) {
  if ('months' in duration) return addMonths(date, duration.months * direction);
  if ('weeks' in duration) return addDays(date, duration.weeks * 7 * direction);
  return addDays(date, duration.days * direction);
}

function focusCellInDOM(root: ParentNode | null | undefined, date: CalendarDate) {
  root?.querySelector<HTMLElement>(`[data-date="${dateKey(date)}"]`)?.focus();
}

/** Moves the focused date, paging the visible range when the date falls outside of it. */
function focusDate(
  state: CalendarState,
  next: CalendarDate,
  firstDayOfWeek: number,
  resolved: Resolved,
) {
  const date = constrainDate(next, resolved.min, resolved.max);
  const { visibleRange } = state;
  const duration = getVisibleDuration(visibleRange);
  if (state.setVisibleRange) {
    if (compareDates(date, visibleRange.start) < 0) {
      state.setVisibleRange(alignEnd(date, duration, firstDayOfWeek));
    } else if (compareDates(date, visibleRange.end) > 0) {
      state.setVisibleRange(alignStart(date, duration, firstDayOfWeek));
    }
  }
  state.setFocusedDate(date);
  if (state.anchorDate) state.highlightDate?.(date);
  return date;
}

function useCalendarBase(
  props: AriaCalendarProps,
  state: CalendarState,
  isRange: boolean,
): CalendarAria {
  const id = useId(props.id);
  const errorMessageId = `${id}-error`;
  const title = useVisibleRangeDescription(state.visibleRange, false);
  const description = useVisibleRangeDescription(state.visibleRange, true);
  const selectedDescription = useSelectedDescription(state, isRange);
  const isInvalid = props.isInvalid ?? state.isInvalid;
  const min = state.minValue ?? props.minValue;
  const max = state.maxValue ?? props.maxValue;
  const isDisabled = Boolean(props.isDisabled || state.isDisabled);

  hookData.set(state, {
    calendarId: id,
    ariaLabel: props['aria-label'],
    ariaLabelledBy: props['aria-labelledby'],
    errorMessageId: isInvalid && props.errorMessage != null ? errorMessageId : undefined,
    selectedDescription,
    minValue: props.minValue,
    maxValue: props.maxValue,
    isDisabled: props.isDisabled,
    isReadOnly: props.isReadOnly,
    isRange,
    firstDayOfWeek: props.firstDayOfWeek,
  });

  // Announce visible range changes made with the page buttons (focus outside the grid), and
  // selection changes, through a polite live region.
  const previousDescription = useRef(description);
  useEffect(() => {
    if (previousDescription.current === description) return;
    previousDescription.current = description;
    const grid = document.getElementById(id)?.querySelector('[role="grid"]');
    if (!grid?.contains(document.activeElement)) announce(description);
  }, [description, id]);

  const previousSelection = useRef(selectedDescription);
  useEffect(() => {
    if (previousSelection.current === selectedDescription) return;
    previousSelection.current = selectedDescription;
    if (selectedDescription) announce(selectedDescription, 4000);
  }, [selectedDescription]);

  const duration = getVisibleDuration(state.visibleRange);
  const pageDuration = props.pageBehavior === 'single' ? unitDuration(duration) : duration;
  const nextDisabled = isDisabled || isAfter(addDays(state.visibleRange.end, 1), max);
  const prevDisabled = isDisabled || isBefore(addDays(state.visibleRange.start, -1), min);

  // If a page button becomes disabled while focused, move focus into the grid.
  const [focusedButton, setFocusedButton] = useState<'prev' | 'next' | null>(null);
  useEffect(() => {
    if ((focusedButton === 'next' && nextDisabled) || (focusedButton === 'prev' && prevDisabled)) {
      setFocusedButton(null);
      focusCellInDOM(document.getElementById(id), state.focusedDate);
    }
  });

  function page(direction: 1 | -1) {
    const resolved = resolve(state);
    // Move the start by the page duration while keeping the visible duration.
    const start = state.visibleRange.start;
    state.setVisibleRange?.(
      alignStart(addDuration(start, pageDuration, direction), duration, dayOfWeek(start)),
    );
    const focused = constrainDate(
      addDuration(state.focusedDate, pageDuration, direction),
      resolved.min,
      resolved.max,
    );
    state.setFocusedDate(focused);
  }

  const labelledBy = props['aria-labelledby'];
  return {
    calendarProps: {
      id,
      role: 'group' as const,
      'aria-label': [props['aria-label'], description].filter(Boolean).join(', '),
      'aria-labelledby': labelledBy ? `${id} ${labelledBy}` : undefined,
      'aria-describedby':
        [props['aria-describedby'], isInvalid && props.errorMessage != null && errorMessageId]
          .filter(Boolean)
          .join(' ') || undefined,
      'aria-disabled': isDisabled || undefined,
      'aria-readonly': props.isReadOnly || state.isReadOnly || undefined,
    },
    prevButtonProps: {
      type: 'button',
      disabled: prevDisabled,
      'aria-label': 'Previous month',
      onClick: () => page(-1),
      onFocus: () => setFocusedButton('prev'),
      onBlur: () => setFocusedButton(null),
    },
    nextButtonProps: {
      type: 'button',
      disabled: nextDisabled,
      'aria-label': 'Next month',
      onClick: () => page(1),
      onFocus: () => setFocusedButton('next'),
      onBlur: () => setFocusedButton(null),
    },
    title,
    errorMessageProps: { id: errorMessageId },
  };
}

/** Supplies calendar grouping and page navigation while leaving date state with the consumer. */
export function useCalendar(props: AriaCalendarProps, state: CalendarState): CalendarAria {
  return useCalendarBase(props, state, false);
}

export interface AriaRangeCalendarProps extends AriaCalendarProps {
  allowsNonContiguousRanges?: boolean;
  /**
   * What happens when the pointer is released outside the calendar, or focus leaves it, in the
   * middle of a range selection: `select` the highlighted range (default) or `reset` it.
   */
  commitBehavior?: 'select' | 'reset' | 'clear';
}

/**
 * A calendar that selects a contiguous range. The consumer's `selectDate` receives the start
 * date and then the end date; provide `anchorDate`, `setAnchorDate`, `highlightedRange`, and
 * `highlightDate` on the state to enable hover/drag highlighting, Escape, and commit behavior.
 */
export function useRangeCalendar(
  props: AriaRangeCalendarProps,
  state: CalendarState,
  ref?: RefObject<HTMLElement>,
): CalendarAria {
  const result = useCalendarBase(props, state, true);
  const commitBehavior = props.commitBehavior ?? 'select';
  const latest = useRef(state);
  latest.current = state;

  function commit() {
    const current = latest.current;
    const anchor = current.anchorDate;
    if (!anchor) return;
    if (commitBehavior === 'select') {
      const range = current.highlightedRange;
      const other = range ? (sameDate(range.start, anchor) ? range.end : range.start) : anchor;
      current.selectDate(other);
    } else {
      current.setAnchorDate?.(null);
    }
  }

  useEffect(() => {
    const root = () => ref?.current ?? document.getElementById(String(result.calendarProps.id));
    function onPointerUp(event: PointerEvent) {
      const element = root();
      const target = event.target as Element | null;
      if (!latest.current.anchorDate || !element || !element.contains(document.activeElement)) {
        return;
      }
      if (!target || !element.contains(target) || !target.closest('button, [role="button"]')) {
        commit();
      }
    }
    window.addEventListener('pointerup', onPointerUp);
    return () => window.removeEventListener('pointerup', onPointerUp);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- reads the latest state via a ref
  }, []);

  return {
    ...result,
    calendarProps: {
      ...result.calendarProps,
      onFocusOut(event: TargetedFocusEvent<HTMLElement>) {
        const next = event.relatedTarget as Node | null;
        if ((!next || !event.currentTarget.contains(next)) && latest.current.anchorDate) commit();
      },
    } satisfies JSX.HTMLAttributes<HTMLElement>,
  };
}

export interface AriaCalendarGridProps {
  startDate?: CalendarDate;
  endDate?: CalendarDate;
  /** The first day of the week, as a day name or 0 (Sunday) – 6 (Saturday). */
  firstDayOfWeek?: DayOfWeek | number;
  weekdayStyle?: 'long' | 'short' | 'narrow';
  'aria-label'?: string;
}

export interface CalendarGridAria {
  gridProps: WithoutRef<JSX.TableHTMLAttributes<HTMLTableElement>>;
  headerProps: WithoutRef<JSX.HTMLAttributes<HTMLTableSectionElement>>;
  weekDays: string[];
  /** The number of weeks (rows) needed to display the grid. */
  weeksInMonth: number;
  /** Returns the seven dates of a grid row; dates outside the month are included. */
  getDatesInWeek(weekIndex: number): CalendarDate[];
}

export function useCalendarGrid(
  props: AriaCalendarGridProps,
  state: CalendarState,
): CalendarGridAria {
  const { locale } = useLocale();
  const resolved = resolve(state);
  const start = props.startDate ?? state.visibleRange.start;
  const end = props.endDate ?? state.visibleRange.end;
  const override = props.firstDayOfWeek ?? resolved.data?.firstDayOfWeek;
  const firstDayOfWeek = getFirstDayOfWeek(locale, override);
  if (resolved.data && props.firstDayOfWeek != null) {
    resolved.data.firstDayOfWeek = props.firstDayOfWeek;
  }
  const description = useVisibleRangeDescription({ start, end }, true);
  const weekdayFormatter = useDateFormatter({
    weekday: props.weekdayStyle ?? 'short',
    timeZone: UTC,
  });
  const weekDays = Array.from({ length: 7 }, (_, index) =>
    // 2024-01-07 was a Sunday.
    weekdayFormatter.format(
      toUTCDate({ year: 2024, month: 1, day: 7 + ((firstDayOfWeek + index) % 7) }),
    ),
  );
  const duration = getVisibleDuration({ start, end });
  const gridStart = 'months' in duration ? startOfMonth(start) : start;
  const gridEnd = 'months' in duration ? endOfMonth(start) : end;
  const firstWeekStart = startOfWeek(gridStart, firstDayOfWeek);
  const weeksInMonth = Math.ceil(
    (Math.round((toUTCDate(gridEnd).getTime() - toUTCDate(firstWeekStart).getTime()) / 86_400_000) +
      1) /
      7,
  );
  const ariaLabel =
    props['aria-label'] ?? [resolved.data?.ariaLabel, description].filter(Boolean).join(', ');

  return {
    gridProps: {
      role: 'grid' as const,
      'aria-label': ariaLabel,
      'aria-labelledby': resolved.data?.ariaLabelledBy,
      'aria-readonly': resolved.isReadOnly || undefined,
      'aria-disabled': resolved.isDisabled || undefined,
      'aria-multiselectable': resolved.isRange || undefined,
    } satisfies WithoutRef<JSX.TableHTMLAttributes<HTMLTableElement>>,
    headerProps: {
      // Day names are already part of each cell's label.
      'aria-hidden': true,
    } satisfies WithoutRef<JSX.HTMLAttributes<HTMLTableSectionElement>>,
    weekDays,
    weeksInMonth,
    getDatesInWeek(weekIndex: number) {
      const weekStart = addDays(firstWeekStart, weekIndex * 7);
      return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
    },
  };
}

export interface AriaCalendarCellProps {
  date: CalendarDate;
  /** Overrides the grid's first day of week for Home/End in week views. */
  firstDayOfWeek?: DayOfWeek | number;
  isDisabled?: boolean;
  isUnavailable?: boolean;
  /** Dates outside the displayed month are disabled and never focused. */
  isOutsideMonth?: boolean;
}

export interface CalendarCellButtonProps extends JSX.ButtonHTMLAttributes<HTMLButtonElement> {
  'data-date': string;
}

export interface CalendarCellAria {
  cellProps: WithoutRef<JSX.TdHTMLAttributes<HTMLTableCellElement>>;
  buttonProps: CalendarCellButtonProps;
  /** The localized day number, e.g. `15`. */
  formattedDate: string;
  isSelected: boolean;
  isFocused: boolean;
  isDisabled: boolean;
  isUnavailable: boolean;
  isOutsideVisibleRange: boolean;
  isInvalid: boolean | undefined;
  isPressed: boolean;
  /** Range calendars: whether the date starts or ends the highlighted range. */
  isSelectionStart: boolean;
  isSelectionEnd: boolean;
}

export function useCalendarCell(
  props: AriaCalendarCellProps,
  state: CalendarState,
  ref: RefObject<HTMLElement>,
): CalendarCellAria {
  const { locale, direction } = useLocale();
  const resolved = resolve(state);
  const { date, isOutsideMonth } = props;
  const firstDayOfWeek = getFirstDayOfWeek(
    locale,
    props.firstDayOfWeek ?? resolved.data?.firstDayOfWeek,
  );
  const outOfBounds = isBefore(date, resolved.min) || isAfter(date, resolved.max);
  const disabled = Boolean(
    props.isDisabled ||
    resolved.isDisabled ||
    outOfBounds ||
    isOutsideMonth ||
    state.isDateDisabled?.(date),
  );
  const unavailable = Boolean(props.isUnavailable || state.isDateUnavailable?.(date));
  const selectable = !disabled && !unavailable;
  const range = resolved.isRange ? state.highlightedRange : undefined;
  const inSelection = range
    ? isInRange(date, range)
    : (state.selectedDates?.some((value) => sameDate(value, date)) ?? false);
  const isInvalid = Boolean(state.isInvalid && inSelection && !state.anchorDate);
  const selected = (inSelection && selectable) || (isInvalid && !disabled);
  const focused = sameDate(date, state.focusedDate) && !isOutsideMonth;
  const outside =
    compareDates(date, state.visibleRange.start) < 0 ||
    compareDates(date, state.visibleRange.end) > 0;
  const [isPressed, setPressed] = useState(false);
  const pointer = useRef<{ anchorPressed: boolean; boundary: boolean } | null>(null);

  const labelFormatter = useDateFormatter({
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: UTC,
  });
  const dayFormatter = useDateFormatter({ day: 'numeric', timeZone: UTC });
  const nativeDate = toUTCDate(date);
  const formattedDate =
    dayFormatter.formatToParts(nativeDate).find((part) => part.type === 'day')?.value ??
    String(date.day);

  let label = labelFormatter.format(nativeDate);
  if (
    range &&
    !state.anchorDate &&
    resolved.data?.selectedDescription &&
    (sameDate(date, range.start) || sameDate(date, range.end))
  ) {
    label = `${resolved.data.selectedDescription}, ${label}`;
  }
  const isToday = sameDate(date, today());
  if (isToday) label = selected ? `Today, ${label} selected` : `Today, ${label}`;
  else if (selected) label = `${label} selected`;
  if (resolved.min && sameDate(date, resolved.min)) label += ', First available date';
  else if (resolved.max && sameDate(date, resolved.max)) label += ', Last available date';

  let prompt: string | undefined;
  if (resolved.isRange && focused && !resolved.isReadOnly && selectable) {
    prompt = state.anchorDate
      ? 'Click to finish selecting date range'
      : 'Click to start selecting date range';
  }
  const promptProps = useDescription(prompt);

  useEffect(() => {
    if (focused && ref.current && document.activeElement?.closest('[role="grid"]')) {
      ref.current.focus({ preventScroll: true });
    }
  }, [focused, ref]);

  function gridRoot() {
    // Prefer the calendar root so focus can move between grids of a multi-month calendar.
    const calendarId = resolve(state).data?.calendarId;
    const calendar = calendarId ? document.getElementById(calendarId) : null;
    return calendar ?? ref.current?.closest('[role="grid"]') ?? null;
  }

  function move(next: CalendarDate) {
    // Capture the grid now: this cell may unmount when the visible range changes.
    const root = gridRoot() ?? document;
    const target = focusDate(state, next, firstDayOfWeek, resolve(state));
    queueMicrotask(() => focusCellInDOM(root.isConnected ? root : document, target));
  }

  function select() {
    if (!selectable || resolved.isReadOnly) return;
    state.selectDate(date);
  }

  function onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
    const duration = getVisibleDuration(state.visibleRange);
    const days = 'days' in duration ? duration.days : 0;
    const rtl = direction === 'rtl';
    let next: CalendarDate | undefined;
    switch (event.key) {
      case 'ArrowLeft':
        next = addDays(date, rtl ? 1 : -1);
        break;
      case 'ArrowRight':
        next = addDays(date, rtl ? -1 : 1);
        break;
      case 'ArrowUp':
        next = addDays(date, days ? -days : -7);
        break;
      case 'ArrowDown':
        next = addDays(date, days ? days : 7);
        break;
      case 'Home':
        if ('months' in duration) next = startOfMonth(date);
        else if ('weeks' in duration) next = startOfWeek(date, firstDayOfWeek);
        else next = state.visibleRange.start;
        break;
      case 'End':
        if ('months' in duration) next = endOfMonth(date);
        else if ('weeks' in duration) next = endOfWeek(date, firstDayOfWeek);
        else next = state.visibleRange.end;
        break;
      case 'PageUp':
      case 'PageDown': {
        const sign = event.key === 'PageUp' ? -1 : 1;
        if (days) next = addDays(date, days * sign);
        else if (event.shiftKey) {
          next = 'months' in duration ? addMonths(date, 12 * sign) : addMonths(date, sign);
        } else next = 'months' in duration ? addMonths(date, sign) : addDays(date, 7 * sign);
        break;
      }
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (!selectable || resolved.isReadOnly) return;
        if (resolved.isRange && !state.anchorDate) {
          // Advance focus so keyboard users see that a range selection has started.
          state.selectDate(date);
          const following = addDays(date, 1);
          if (!isAfter(following, resolved.max)) move(following);
        } else {
          state.selectDate(date);
        }
        return;
      case 'Escape':
        if (state.anchorDate && state.setAnchorDate) {
          event.preventDefault();
          state.setAnchorDate(null);
        }
        return;
      default:
        return;
    }
    event.preventDefault();
    move(next);
  }

  function onPointerDown(event: TargetedPointerEvent<HTMLElement>) {
    // Allow touch drags to continue outside the pressed cell.
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (!selectable || event.button > 0) return;
    setPressed(true);
    if (resolved.isReadOnly) {
      state.setFocusedDate(date);
      return;
    }
    if (!resolved.isRange || state.anchorDate || event.pointerType === 'touch') return;
    const highlighted = state.highlightedRange;
    if (highlighted && !isInvalid && state.setAnchorDate) {
      // Dragging an existing range boundary adjusts that end of the range.
      if (sameDate(date, highlighted.start) || sameDate(date, highlighted.end)) {
        state.setAnchorDate(
          sameDate(date, highlighted.start) ? highlighted.end : highlighted.start,
        );
        state.setFocusedDate(date);
        pointer.current = { anchorPressed: false, boundary: true };
        return;
      }
    }
    state.selectDate(date);
    state.setFocusedDate(date);
    pointer.current = { anchorPressed: true, boundary: false };
  }

  function onPointerUp(event: TargetedPointerEvent<HTMLElement>) {
    setPressed(false);
    const pressed = pointer.current;
    pointer.current = null;
    if (!selectable || resolved.isReadOnly || !resolved.isRange) return;
    if (pressed?.boundary) {
      // Released on the boundary that was pressed: start a new selection from it.
      state.setAnchorDate?.(date);
    } else if (state.anchorDate && !pressed?.anchorPressed) {
      state.selectDate(date);
      state.setFocusedDate(date);
    } else if (event.pointerType === 'touch' && !state.anchorDate) {
      state.selectDate(date);
      state.setFocusedDate(date);
    }
  }

  function onClick(event: TargetedMouseEvent<HTMLElement>) {
    // Range selection is driven by pointer events; only handle virtual clicks (detail 0) from
    // assistive technology there.
    if (resolved.isRange && event.detail > 0) return;
    select();
    if (selectable && !resolved.isReadOnly) state.setFocusedDate(date);
  }

  const tabIndex =
    resolved.isDisabled || isOutsideMonth || outOfBounds ? undefined : focused ? 0 : -1;

  return {
    cellProps: {
      role: 'gridcell' as const,
      'aria-selected': selected || undefined,
      'aria-disabled': !selectable || undefined,
      'aria-invalid': isInvalid || undefined,
    } satisfies WithoutRef<JSX.TdHTMLAttributes<HTMLTableCellElement>>,
    buttonProps: {
      type: 'button',
      tabIndex,
      'aria-disabled': !selectable || undefined,
      'aria-invalid': isInvalid || undefined,
      'aria-label': label,
      'aria-current': isToday ? 'date' : undefined,
      'aria-describedby':
        [isInvalid ? resolved.data?.errorMessageId : undefined, promptProps['aria-describedby']]
          .filter(Boolean)
          .join(' ') || undefined,
      'data-date': dateKey(date),
      onClick,
      onPointerDown,
      onPointerUp,
      onPointerLeave: () => setPressed(false),
      onPointerEnter(event: TargetedPointerEvent<HTMLElement>) {
        if (
          resolved.isRange &&
          state.anchorDate &&
          selectable &&
          (event.pointerType !== 'touch' || pointer.current)
        ) {
          if (state.highlightDate) state.highlightDate(date);
          else state.setFocusedDate(date);
        }
      },
      onContextMenu(event: TargetedMouseEvent<HTMLElement>) {
        event.preventDefault();
      },
      onFocus: () => {
        if (!sameDate(state.focusedDate, date)) state.setFocusedDate(date);
      },
      onKeyDown,
    } satisfies CalendarCellButtonProps,
    formattedDate,
    isSelected: selected,
    isFocused: focused,
    isDisabled: disabled,
    isUnavailable: unavailable,
    isOutsideVisibleRange: outside,
    isInvalid: state.isInvalid ? isInvalid : undefined,
    isPressed,
    isSelectionStart: Boolean(range && sameDate(date, range.start)),
    isSelectionEnd: Boolean(range && sameDate(date, range.end)),
  };
}

export interface AriaCalendarHeadingProps {
  id?: string;
  level?: 1 | 2 | 3 | 4 | 5 | 6;
}

export interface CalendarHeadingAria {
  headingProps: WithoutRef<JSX.HTMLAttributes<HTMLHeadingElement>>;
}

/**
 * Props for the visible calendar title. Visible range changes are announced by `useCalendar`
 * through a live region, so the heading itself is not live (avoiding duplicate announcements).
 */
export function useCalendarHeading(props: AriaCalendarHeadingProps = {}): CalendarHeadingAria {
  const id = useId(props.id);
  return {
    headingProps: {
      id,
      role: 'heading' as const,
      'aria-level': props.level ?? 2,
    } satisfies WithoutRef<JSX.HTMLAttributes<HTMLHeadingElement>>,
  };
}

export interface CalendarPickerItem {
  key: number;
  label: string;
  isDisabled: boolean;
  buttonProps: JSX.ButtonHTMLAttributes<HTMLButtonElement>;
}

export interface CalendarPickerAria {
  gridProps: WithoutRef<JSX.HTMLAttributes<HTMLElement>>;
  items: CalendarPickerItem[];
}

function jumpTo(state: CalendarState, date: CalendarDate, locale: string) {
  const resolved = resolve(state);
  const target = constrainDate(date, resolved.min, resolved.max);
  const duration = getVisibleDuration(state.visibleRange);
  state.setVisibleRange?.(
    alignStart(target, duration, getFirstDayOfWeek(locale, resolved.data?.firstDayOfWeek)),
  );
  state.setFocusedDate(target);
}

export function useCalendarMonthPicker(
  props: { 'aria-label'?: string } = {},
  state: CalendarState,
): CalendarPickerAria {
  const { locale } = useLocale();
  const resolved = resolve(state);
  const formatter = useDateFormatter({ month: 'long', timeZone: UTC });
  const items: CalendarPickerItem[] = Array.from({ length: 12 }, (_, index) => {
    const month = index + 1;
    const date = { ...state.focusedDate, month, day: 1 };
    const selected = month === state.focusedDate.month;
    const disabled =
      resolved.isDisabled ||
      isAfter(date, resolved.max) ||
      isBefore(endOfMonth(date), resolved.min);
    return {
      key: month,
      label: formatter.format(toUTCDate(date)),
      isDisabled: disabled,
      buttonProps: {
        type: 'button',
        'aria-pressed': selected,
        disabled,
        tabIndex: selected ? 0 : -1,
        onClick: () =>
          jumpTo(state, addMonths(state.focusedDate, month - state.focusedDate.month), locale),
      },
    };
  });
  return {
    gridProps: {
      role: 'grid' as const,
      'aria-label': props['aria-label'] ?? 'Choose month',
    } satisfies JSX.HTMLAttributes<HTMLElement>,
    items,
  };
}

export function useCalendarYearPicker(
  props: { minYear?: number; maxYear?: number; 'aria-label'?: string } = {},
  state: CalendarState,
): CalendarPickerAria {
  const { locale } = useLocale();
  const resolved = resolve(state);
  const min = props.minYear ?? resolved.min?.year ?? state.focusedDate.year - 10;
  const max = props.maxYear ?? resolved.max?.year ?? state.focusedDate.year + 10;
  const items: CalendarPickerItem[] = Array.from(
    { length: Math.max(0, max - min + 1) },
    (_, index) => {
      const year = min + index;
      const selected = year === state.focusedDate.year;
      const disabled =
        resolved.isDisabled ||
        (resolved.min != null && year < resolved.min.year) ||
        (resolved.max != null && year > resolved.max.year);
      return {
        key: year,
        label: String(year),
        isDisabled: disabled,
        buttonProps: {
          type: 'button',
          'aria-pressed': selected,
          disabled,
          tabIndex: selected ? 0 : -1,
          onClick: () =>
            jumpTo(
              state,
              addMonths(state.focusedDate, (year - state.focusedDate.year) * 12),
              locale,
            ),
        },
      };
    },
  );
  return {
    gridProps: {
      role: 'grid' as const,
      'aria-label': props['aria-label'] ?? 'Choose year',
    } satisfies JSX.HTMLAttributes<HTMLElement>,
    items,
  };
}
