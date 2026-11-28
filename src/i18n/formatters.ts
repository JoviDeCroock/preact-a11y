/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { useMemo } from 'preact/hooks';
import { useLocale } from './I18nProvider';

type OptionValue = string | number | boolean | undefined | null | readonly unknown[] | object;

/** Builds an order-independent cache key for an Intl options bag. */
function optionsKey(options: object | undefined): string {
  if (!options) return '';
  const entries = Object.entries(options as Record<string, OptionValue>).filter(
    ([, value]) => value !== undefined,
  );
  // oxlint-disable-next-line unicorn/no-array-sort -- sorting a freshly created array
  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return entries
    .map(([key, value]) => `${key}=${typeof value === 'object' ? JSON.stringify(value) : value}`)
    .join(',');
}

function cached<T>(cache: Map<string, T>, key: string, create: () => T): T {
  let value = cache.get(key);
  if (!value) {
    value = create();
    cache.set(key, value);
  }
  return value;
}

const collatorCache = new Map<string, Intl.Collator>();
const numberCache = new Map<string, Intl.NumberFormat>();
const dateCache = new Map<string, Intl.DateTimeFormat>();
const listCache = new Map<string, Intl.ListFormat>();

/** Returns a cached `Intl.Collator` for a locale and options. */
export function getCollator(locale: string, options?: Intl.CollatorOptions): Intl.Collator {
  return cached(
    collatorCache,
    `${locale}|${optionsKey(options)}`,
    () => new Intl.Collator(locale, options),
  );
}

/** Returns a cached `Intl.NumberFormat` for a locale and options. */
export function getNumberFormatter(
  locale: string,
  options?: Intl.NumberFormatOptions,
): Intl.NumberFormat {
  return cached(
    numberCache,
    `${locale}|${optionsKey(options)}`,
    () => new Intl.NumberFormat(locale, options),
  );
}

export interface DateFormatterOptions extends Intl.DateTimeFormatOptions {
  calendar?: string;
}

let buggyHour12: boolean | undefined;
function hasBuggyHour12Behavior() {
  // Some engines format midnight as "24" for `hour12: false` instead of using the h23 cycle.
  buggyHour12 ??=
    new Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: false }).format(
      new Date(2020, 2, 3, 0),
    ) === '24';
  return buggyHour12;
}

const preferredHourCycles: Record<
  'true' | 'false',
  Record<string, Intl.DateTimeFormatOptions['hourCycle']>
> = {
  true: { ja: 'h11' },
  false: {},
};

/** Returns a cached `Intl.DateTimeFormat`, normalizing buggy `hour12` handling like React Aria. */
export function getDateFormatter(
  locale: string,
  options: DateFormatterOptions = {},
): Intl.DateTimeFormat {
  let resolvedOptions = options;
  if (typeof options.hour12 === 'boolean' && hasBuggyHour12Behavior()) {
    const { hour12, ...rest } = options;
    const language = locale.split('-')[0] ?? locale;
    resolvedOptions = {
      ...rest,
      hourCycle:
        preferredHourCycles[String(hour12) as 'true' | 'false'][language] ??
        (hour12 ? 'h12' : 'h23'),
    };
  }
  return cached(
    dateCache,
    `${locale}|${optionsKey(resolvedOptions)}`,
    () => new Intl.DateTimeFormat(locale, resolvedOptions),
  );
}

/** Returns a cached `Intl.ListFormat` for a locale and options. */
export function getListFormatter(
  locale: string,
  options?: Intl.ListFormatOptions,
): Intl.ListFormat {
  return cached(
    listCache,
    `${locale}|${optionsKey(options)}`,
    () => new Intl.ListFormat(locale, options),
  );
}

/** Provides a locale-aware string collator, shared across components with equal options. */
export function useCollator(options?: Intl.CollatorOptions): Intl.Collator {
  const { locale } = useLocale();
  const key = optionsKey(options);
  return useMemo(() => getCollator(locale, options), [locale, key]);
}

/** Provides a locale-aware date formatter. Identity is stable while locale and options match. */
export function useDateFormatter(options?: DateFormatterOptions): Intl.DateTimeFormat {
  const { locale } = useLocale();
  const key = optionsKey(options);
  return useMemo(() => getDateFormatter(locale, options), [locale, key]);
}

/** Provides a locale-aware number formatter. Identity is stable while locale and options match. */
export function useNumberFormatter(options?: Intl.NumberFormatOptions): Intl.NumberFormat {
  const { locale } = useLocale();
  const key = optionsKey(options);
  return useMemo(() => getNumberFormatter(locale, options), [locale, key]);
}

/** Provides a locale-aware list formatter. Identity is stable while locale and options match. */
export function useListFormatter(options?: Intl.ListFormatOptions): Intl.ListFormat {
  const { locale } = useLocale();
  const key = optionsKey(options);
  return useMemo(() => getListFormatter(locale, options), [locale, key]);
}

export interface Filter {
  /** Returns whether a string starts with a given substring. */
  startsWith(string: string, substring: string): boolean;
  /** Returns whether a string ends with a given substring. */
  endsWith(string: string, substring: string): boolean;
  /** Returns whether a string contains a given substring. */
  contains(string: string, substring: string): boolean;
}

/** Creates locale-aware string matching helpers backed by an `Intl.Collator`. */
export function createFilter(collator: Intl.Collator): Filter {
  const equal = (left: string, right: string) => collator.compare(left, right) === 0;
  const ignoresPunctuation = collator.resolvedOptions().ignorePunctuation;
  // Collation equivalents can differ in UTF-16 length (e.g. "ß" and "ss", ligatures, ignorable
  // punctuation). Pure ASCII input without ignorable punctuation always compares length-for-length,
  // so the slower variable-length scan is only needed otherwise.
  // oxlint-disable-next-line no-control-regex
  const needsVariableLength = (value: string) => ignoresPunctuation || /[^\x00-\x7f]/.test(value);
  return {
    startsWith(string, substring) {
      if (substring.length === 0) return true;
      string = string.normalize('NFC');
      substring = substring.normalize('NFC');
      if (equal(string.slice(0, substring.length), substring)) return true;
      if (!needsVariableLength(string + substring)) return false;
      const characters = Array.from(string);
      let prefix = '';
      for (const character of characters) {
        prefix += character;
        if (prefix.length > substring.length * 4) break;
        if (prefix.length !== substring.length && equal(prefix, substring)) return true;
      }
      return false;
    },
    endsWith(string, substring) {
      if (substring.length === 0) return true;
      string = string.normalize('NFC');
      substring = substring.normalize('NFC');
      if (substring.length <= string.length && equal(string.slice(-substring.length), substring)) {
        return true;
      }
      if (!needsVariableLength(string + substring)) return false;
      const characters = Array.from(string);
      let suffix = '';
      for (let index = characters.length - 1; index >= 0; index--) {
        suffix = characters[index] + suffix;
        if (suffix.length > substring.length * 4) break;
        if (suffix.length !== substring.length && equal(suffix, substring)) return true;
      }
      return false;
    },
    contains(string, substring) {
      if (substring.length === 0) return true;
      string = string.normalize('NFC');
      substring = substring.normalize('NFC');
      const length = substring.length;
      for (let start = 0; start + length <= string.length; start++) {
        if (equal(string.slice(start, start + length), substring)) return true;
      }
      if (!needsVariableLength(string + substring)) return false;
      const maxLength = length * 4;
      const characters = Array.from(string);
      for (let start = 0; start < characters.length; start++) {
        let slice = '';
        for (let end = start; end < characters.length && slice.length < maxLength; end++) {
          slice += characters[end];
          if (slice.length !== length && equal(slice, substring)) return true;
        }
      }
      return false;
    },
  };
}

/**
 * Provides localized string search functionality for filtering or matching items in a list.
 * Defaults to base sensitivity (case and accent insensitive) when no options are passed.
 */
export function useFilter(options: Intl.CollatorOptions = { sensitivity: 'base' }): Filter {
  const collator = useCollator({ usage: 'search', ...options });
  return useMemo(() => createFilter(collator), [collator]);
}
