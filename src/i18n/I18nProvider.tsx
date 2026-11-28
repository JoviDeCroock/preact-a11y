/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { createContext } from 'preact';
import type { ComponentChildren } from 'preact';
import { useContext, useEffect, useMemo, useState } from 'preact/hooks';

export type TextDirection = 'ltr' | 'rtl';

export interface LocaleContextValue {
  locale: string;
  direction: TextDirection;
}

/** Alias matching React Aria's `Locale` type name. */
export type Locale = LocaleContextValue;

// Scripts and languages that are written right to left. Used when Intl.Locale text info is
// unavailable (e.g. Firefox and older engines).
const RTL_SCRIPTS = /* @__PURE__ */ new Set([
  'Arab',
  'Syrc',
  'Samr',
  'Mand',
  'Thaa',
  'Mend',
  'Nkoo',
  'Adlm',
  'Rohg',
  'Hebr',
]);
const RTL_LANGS = /* @__PURE__ */ new Set([
  'ae',
  'ar',
  'arc',
  'bcc',
  'bqi',
  'ckb',
  'dv',
  'fa',
  'glk',
  'he',
  'ku',
  'mzn',
  'nqo',
  'pnb',
  'ps',
  'sd',
  'ug',
  'ur',
  'yi',
]);

interface LocaleWithTextInfo extends Intl.Locale {
  getTextInfo?: () => { direction?: string };
  textInfo?: { direction?: string };
}

/** Determines the writing direction for a BCP 47 locale string. */
export function getTextDirection(locale: string): TextDirection {
  try {
    if (typeof Intl.Locale === 'function') {
      const maximized = new Intl.Locale(locale).maximize() as LocaleWithTextInfo;
      const textInfo =
        typeof maximized.getTextInfo === 'function' ? maximized.getTextInfo() : maximized.textInfo;
      if (textInfo?.direction) return textInfo.direction === 'rtl' ? 'rtl' : 'ltr';
      if (maximized.script) return RTL_SCRIPTS.has(maximized.script) ? 'rtl' : 'ltr';
    }
  } catch {
    // Invalid locale tags fall back to the language subtag below.
  }
  const language = locale.split(/[-_]/)[0]?.toLowerCase() ?? '';
  return RTL_LANGS.has(language) ? 'rtl' : 'ltr';
}

/** Returns whether a locale is written right to left. */
export function isRTL(locale: string): boolean {
  return getTextDirection(locale) === 'rtl';
}

const localeSymbol = Symbol.for('react-aria.i18n.locale');

function readDefaultLocale(): string {
  let locale =
    (typeof window !== 'undefined' &&
      (window as unknown as Record<symbol, string | undefined>)[localeSymbol]) ||
    (typeof navigator !== 'undefined' &&
      (navigator.language || (navigator as Navigator & { userLanguage?: string }).userLanguage)) ||
    'en-US';
  try {
    Intl.DateTimeFormat.supportedLocalesOf([locale]);
  } catch {
    locale = 'en-US';
  }
  return locale;
}

/** Reads the runtime's preferred locale and direction, validating the tag with Intl. */
export function getDefaultLocale(): LocaleContextValue {
  const locale = readDefaultLocale();
  return { locale, direction: getTextDirection(locale) };
}

let currentLocale: LocaleContextValue | undefined;
const listeners = new Set<(locale: LocaleContextValue) => void>();

function currentDefaultLocale() {
  // Without subscribers no languagechange listener is attached, so the cache may be stale.
  if (!currentLocale || listeners.size === 0) {
    const next = getDefaultLocale();
    if (currentLocale?.locale !== next.locale) currentLocale = next;
  }
  return currentLocale!;
}

function updateLocale() {
  currentLocale = getDefaultLocale();
  for (const listener of listeners) listener(currentLocale);
}

/** Returns the runtime default locale and re-renders when the browser fires `languagechange`. */
export function useDefaultLocale(): LocaleContextValue {
  const [defaultLocale, setDefaultLocale] = useState(currentDefaultLocale);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (listeners.size === 0) window.addEventListener('languagechange', updateLocale);
    listeners.add(setDefaultLocale);
    // The language may have changed between the initial render and subscribing.
    const latest = currentDefaultLocale();
    setDefaultLocale((previous) =>
      previous.locale === latest.locale && previous.direction === latest.direction
        ? previous
        : latest,
    );
    return () => {
      listeners.delete(setDefaultLocale);
      if (listeners.size === 0) window.removeEventListener('languagechange', updateLocale);
    };
  }, []);

  return defaultLocale;
}

const LocaleContext = /* @__PURE__ */ createContext<LocaleContextValue | null>(null);

export interface I18nProviderProps {
  children: ComponentChildren;
  /** The locale to apply to children. When omitted, the runtime default locale is used. */
  locale?: string;
}

function I18nProviderWithLocale({
  children,
  locale,
}: {
  children: ComponentChildren;
  locale: string;
}) {
  const value = useMemo(() => ({ locale, direction: getTextDirection(locale) }), [locale]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

function I18nProviderWithDefaultLocale({ children }: { children: ComponentChildren }) {
  const value = useDefaultLocale();
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

/**
 * Provides the locale for the application to all child components. Without a `locale` prop the
 * runtime default locale is used and kept in sync with `languagechange` events.
 */
export function I18nProvider({ children, locale }: I18nProviderProps) {
  return locale ? (
    <I18nProviderWithLocale locale={locale}>{children}</I18nProviderWithLocale>
  ) : (
    <I18nProviderWithDefaultLocale>{children}</I18nProviderWithDefaultLocale>
  );
}

/** Returns the current locale and layout direction. */
export function useLocale(): LocaleContextValue {
  const defaultLocale = useDefaultLocale();
  const context = useContext(LocaleContext);
  return context ?? defaultLocale;
}
