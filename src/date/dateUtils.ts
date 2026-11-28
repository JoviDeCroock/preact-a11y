/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 *
 * Gregorian date math on plain `{year, month, day}` objects. This deliberately avoids a
 * dependency on @internationalized/date; dates are computed in UTC to sidestep DST.
 */

export interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

export interface CalendarRange {
  start: CalendarDate;
  end: CalendarDate;
}

export type DayOfWeek = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';

export type VisibleDuration = { months: number } | { weeks: number } | { days: number };

const DAYS: DayOfWeek[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export function dateKey(date: CalendarDate) {
  return `${String(date.year).padStart(4, '0')}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`;
}

export function toUTCDate(date: CalendarDate) {
  const value = new Date(Date.UTC(date.year, date.month - 1, date.day));
  // Date.UTC maps years 0–99 to 1900–1999.
  if (date.year < 100) value.setUTCFullYear(date.year);
  return value;
}

export function fromUTCDate(date: Date): CalendarDate {
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

export function addDays(date: CalendarDate, days: number): CalendarDate {
  const value = toUTCDate(date);
  value.setUTCDate(value.getUTCDate() + days);
  return fromUTCDate(value);
}

export function addMonths(date: CalendarDate, months: number): CalendarDate {
  const index = date.year * 12 + (date.month - 1) + months;
  const year = Math.floor(index / 12);
  const month = index - year * 12 + 1;
  return { year, month, day: Math.min(date.day, lastDayOfMonth(year, month)) };
}

function lastDayOfMonth(year: number, month: number) {
  const next = toUTCDate({ year, month: month + 1, day: 1 });
  next.setUTCDate(0);
  return next.getUTCDate();
}

export function compareDates(left: CalendarDate, right: CalendarDate) {
  return left.year - right.year || left.month - right.month || left.day - right.day;
}

export function sameDate(
  left: CalendarDate | null | undefined,
  right: CalendarDate | null | undefined,
) {
  return left != null && right != null && compareDates(left, right) === 0;
}

export function startOfMonth(date: CalendarDate): CalendarDate {
  return { ...date, day: 1 };
}

export function endOfMonth(date: CalendarDate): CalendarDate {
  return { ...date, day: lastDayOfMonth(date.year, date.month) };
}

/** 0 = Sunday … 6 = Saturday. */
export function dayOfWeek(date: CalendarDate) {
  return toUTCDate(date).getUTCDay();
}

export function startOfWeek(date: CalendarDate, firstDayOfWeek: number) {
  return addDays(date, -((dayOfWeek(date) - firstDayOfWeek + 7) % 7));
}

export function endOfWeek(date: CalendarDate, firstDayOfWeek: number) {
  return addDays(startOfWeek(date, firstDayOfWeek), 6);
}

export function daysBetween(start: CalendarDate, end: CalendarDate) {
  return Math.round((toUTCDate(end).getTime() - toUTCDate(start).getTime()) / 86_400_000);
}

export function monthsBetween(start: CalendarDate, end: CalendarDate) {
  return (end.year - start.year) * 12 + end.month - start.month;
}

export function today(): CalendarDate {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

export function isBefore(date: CalendarDate, min: CalendarDate | null | undefined) {
  return min != null && compareDates(date, min) < 0;
}

export function isAfter(date: CalendarDate, max: CalendarDate | null | undefined) {
  return max != null && compareDates(date, max) > 0;
}

export function constrainDate(
  date: CalendarDate,
  min: CalendarDate | null | undefined,
  max: CalendarDate | null | undefined,
) {
  if (isBefore(date, min)) return min!;
  if (isAfter(date, max)) return max!;
  return date;
}

export function isInRange(date: CalendarDate, range: CalendarRange | null | undefined) {
  return (
    range != null && compareDates(date, range.start) >= 0 && compareDates(date, range.end) <= 0
  );
}

/** Infers the visible duration of a calendar from its visible range. */
export function getVisibleDuration(range: CalendarRange): VisibleDuration {
  if (range.start.day === 1 && sameDate(range.end, endOfMonth(range.end))) {
    return { months: monthsBetween(range.start, range.end) + 1 };
  }
  const days = daysBetween(range.start, range.end) + 1;
  return days % 7 === 0 ? { weeks: days / 7 } : { days };
}

/** Returns the visible range that starts at (or is aligned to the start of) `date`. */
export function alignStart(
  date: CalendarDate,
  duration: VisibleDuration,
  firstDayOfWeek: number,
): CalendarRange {
  if ('months' in duration) {
    const start = startOfMonth(date);
    return { start, end: endOfMonth(addMonths(start, duration.months - 1)) };
  }
  const start = 'weeks' in duration ? startOfWeek(date, firstDayOfWeek) : date;
  const days = 'weeks' in duration ? duration.weeks * 7 : duration.days;
  return { start, end: addDays(start, days - 1) };
}

/** Returns the visible range that ends at (or is aligned to the end of) `date`. */
export function alignEnd(
  date: CalendarDate,
  duration: VisibleDuration,
  firstDayOfWeek: number,
): CalendarRange {
  if ('months' in duration) {
    return alignStart(addMonths(startOfMonth(date), -(duration.months - 1)), duration, 0);
  }
  const end = 'weeks' in duration ? endOfWeek(date, firstDayOfWeek) : date;
  const days = 'weeks' in duration ? duration.weeks * 7 : duration.days;
  return { start: addDays(end, -(days - 1)), end };
}

// Regions whose week starts on Sunday or Saturday (CLDR); all others start on Monday.
const SUNDAY_REGIONS = /* @__PURE__ */ new Set([
  'AG',
  'AS',
  'BD',
  'BR',
  'BS',
  'BT',
  'BW',
  'BZ',
  'CA',
  'CN',
  'CO',
  'DM',
  'DO',
  'ET',
  'GT',
  'GU',
  'HK',
  'HN',
  'ID',
  'IL',
  'IN',
  'JM',
  'JP',
  'KE',
  'KH',
  'KR',
  'LA',
  'MH',
  'MM',
  'MO',
  'MT',
  'MX',
  'MZ',
  'NI',
  'NP',
  'PA',
  'PE',
  'PH',
  'PK',
  'PR',
  'PT',
  'PY',
  'SA',
  'SG',
  'SV',
  'TH',
  'TT',
  'TW',
  'UM',
  'US',
  'VE',
  'VI',
  'WS',
  'YE',
  'ZA',
  'ZW',
]);
const SATURDAY_REGIONS = /* @__PURE__ */ new Set([
  'AE',
  'AF',
  'BH',
  'DJ',
  'DZ',
  'EG',
  'IQ',
  'IR',
  'JO',
  'KW',
  'LY',
  'OM',
  'QA',
  'SD',
  'SY',
]);

interface WeekInfoLocale extends Intl.Locale {
  getWeekInfo?: () => { firstDay: number };
  weekInfo?: { firstDay: number };
}

/** Resolves the first day of the week (0 = Sunday) for a locale, honoring an explicit override. */
export function getFirstDayOfWeek(locale: string, override?: DayOfWeek | number) {
  if (typeof override === 'number') return ((override % 7) + 7) % 7;
  if (override) return DAYS.indexOf(override);
  try {
    const parsed = new Intl.Locale(locale) as WeekInfoLocale;
    // A `-u-fw-` extension (e.g. `en-US-u-fw-mon`) wins over region data.
    const fw = /-u(?:-[a-z0-9]{2,8})*-fw-([a-z]{3})/i.exec(locale)?.[1]?.toLowerCase();
    if (fw && DAYS.includes(fw as DayOfWeek)) return DAYS.indexOf(fw as DayOfWeek);
    const info = parsed.getWeekInfo?.() ?? parsed.weekInfo;
    if (info?.firstDay) return info.firstDay % 7;
    const region = parsed.maximize().region;
    if (region && SUNDAY_REGIONS.has(region)) return 0;
    if (region && SATURDAY_REGIONS.has(region)) return 6;
    return 1;
  } catch {
    return 0;
  }
}
