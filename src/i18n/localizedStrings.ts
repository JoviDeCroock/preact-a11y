/*
 * Copyright 2022 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { useMemo } from 'preact/hooks';
import { useLocale } from './I18nProvider';

export type LocalizedStringVariables = Record<string, boolean | number | string> | undefined;

export type LocalizedString =
  | string
  | ((
      variables: LocalizedStringVariables,
      formatter?: LocalizedStringFormatter<string, LocalizedString>,
    ) => string);

export type LocalizedStrings<
  Key extends string = string,
  Message extends LocalizedString = string,
> = Record<string, Record<Key, Message>>;

function localeParts(locale: string): { language: string; script?: string } {
  try {
    const parsed = new Intl.Locale(locale);
    return { language: parsed.language, script: parsed.script };
  } catch {
    const [language] = locale.split('-');
    return { language: language || locale };
  }
}

/** A locale-aware message lookup with exact, script, language, and default fallbacks. */
export class LocalizedStringDictionary<
  Key extends string = string,
  Message extends LocalizedString = string,
> {
  readonly #messages: LocalizedStrings<Key, Message>;
  readonly #defaultLocale: string;
  readonly #packageName?: string;
  readonly #resolved = new Map<string, Record<Key, Message>>();

  constructor(
    messages: LocalizedStrings<Key, Message>,
    defaultLocale = 'en-US',
    packageName?: string,
  ) {
    this.#messages = Object.fromEntries(Object.entries(messages).filter(([, value]) => value));
    this.#defaultLocale = defaultLocale;
    this.#packageName = packageName;
  }

  /**
   * Returns a dictionary registered for a package by a server-rendered localization script
   * (`window[Symbol.for('react-aria.i18n.strings')]`), if any.
   */
  static getGlobalDictionaryForPackage<
    Key extends string = string,
    Message extends LocalizedString = string,
  >(packageName: string): LocalizedStringDictionary<Key, Message> | null {
    if (typeof window === 'undefined') return null;
    const locale = (window as unknown as Record<symbol, string | undefined>)[localeSymbol];
    if (!locale) return null;
    let dictionary = globalDictionaries.get(packageName);
    if (!dictionary) {
      const strings = (
        window as unknown as Record<symbol, Record<string, Record<string, string>> | undefined>
      )[stringsSymbol]?.[packageName];
      if (!strings) return null;
      dictionary = new LocalizedStringDictionary({ [locale]: strings }, locale, packageName);
      globalDictionaries.set(packageName, dictionary);
    }
    return dictionary as unknown as LocalizedStringDictionary<Key, Message>;
  }

  getStringsForLocale(locale: string): Record<Key, Message> {
    const cached = this.#resolved.get(locale);
    if (cached) return cached;

    const { language, script } = localeParts(locale);
    const messages =
      this.#messages[locale] ??
      (script ? this.#messages[`${language}-${script}`] : undefined) ??
      this.#messages[language] ??
      Object.entries(this.#messages).find(([key]) => key.startsWith(`${language}-`))?.[1] ??
      this.#messages[this.#defaultLocale] ??
      Object.values(this.#messages)[0];

    if (!messages) {
      const source = this.#packageName ? ` for ${this.#packageName}` : '';
      throw new Error(`No localized messages are available${source}.`);
    }

    this.#resolved.set(locale, messages);
    return messages;
  }

  getStringForLocale(key: Key, locale: string): Message {
    const message = this.getStringsForLocale(locale)[key];
    if (message == null) {
      const source = this.#packageName ? ` in ${this.#packageName}` : '';
      throw new Error(`Missing localized message "${key}" for locale "${locale}"${source}.`);
    }
    return message;
  }
}

type DeferredString = string | (() => string);
type AnyFormatter = LocalizedStringFormatter<string, LocalizedString>;

const localeSymbol = Symbol.for('react-aria.i18n.locale');
const stringsSymbol = Symbol.for('react-aria.i18n.strings');
const globalDictionaries = new Map<string, LocalizedStringDictionary<string, LocalizedString>>();

// --- Minimal ICU MessageFormat support for plain string messages. ---

type MessagePart =
  | string
  | { type: 'pound' }
  | { type: 'argument'; name: string; format?: 'number' }
  | {
      type: 'plural' | 'selectordinal' | 'select';
      name: string;
      offset: number;
      options: Record<string, MessagePart[]>;
    };

const parsedMessages = new Map<string, MessagePart[]>();

function parseMessage(message: string): MessagePart[] {
  let parsed = parsedMessages.get(message);
  if (!parsed) {
    const state = { index: 0 };
    parsed = parseParts(message, state, false, false);
    parsedMessages.set(message, parsed);
  }
  return parsed;
}

function parseParts(
  source: string,
  state: { index: number },
  nested: boolean,
  allowPound: boolean,
): MessagePart[] {
  const parts: MessagePart[] = [];
  let text = '';
  const flush = () => {
    if (text) parts.push(text);
    text = '';
  };
  while (state.index < source.length) {
    const character = source[state.index]!;
    if (character === "'") {
      const next = source[state.index + 1];
      if (next === "'") {
        text += "'";
        state.index += 2;
      } else if (next === '{' || next === '}' || next === '#') {
        const end = source.indexOf("'", state.index + 1);
        const stop = end < 0 ? source.length : end;
        text += source.slice(state.index + 1, stop).replace(/''/g, "'");
        state.index = stop + 1;
      } else {
        text += character;
        state.index++;
      }
    } else if (character === '{') {
      flush();
      state.index++;
      parts.push(parseArgument(source, state, allowPound));
    } else if (character === '}' && nested) {
      break;
    } else if (character === '#' && allowPound) {
      flush();
      parts.push({ type: 'pound' });
      state.index++;
    } else {
      text += character;
      state.index++;
    }
  }
  flush();
  return parts;
}

function readToken(source: string, state: { index: number }): string {
  while (/\s/.test(source[state.index] ?? '')) state.index++;
  const start = state.index;
  while (state.index < source.length && !/[\s,{}]/.test(source[state.index]!)) state.index++;
  return source.slice(start, state.index);
}

function skip(source: string, state: { index: number }, character: string) {
  while (/\s/.test(source[state.index] ?? '')) state.index++;
  if (source[state.index] === character) {
    state.index++;
    return true;
  }
  return false;
}

function parseArgument(source: string, state: { index: number }, allowPound: boolean): MessagePart {
  const name = readToken(source, state);
  if (skip(source, state, '}')) return { type: 'argument', name };
  skip(source, state, ',');
  const type = readToken(source, state);
  if (type !== 'plural' && type !== 'select' && type !== 'selectordinal') {
    // Simple formatted argument such as `{count, number}`; ignore any style segment.
    let depth = 1;
    while (state.index < source.length && depth > 0) {
      if (source[state.index] === '{') depth++;
      else if (source[state.index] === '}') depth--;
      state.index++;
    }
    return { type: 'argument', name, format: type === 'number' ? 'number' : undefined };
  }
  skip(source, state, ',');
  let offset = 0;
  const options: Record<string, MessagePart[]> = {};
  while (state.index < source.length) {
    if (skip(source, state, '}')) break;
    const key = readToken(source, state);
    if (!key) {
      state.index++;
      continue;
    }
    if (key.startsWith('offset:')) {
      offset = Number(key.slice(7)) || 0;
      continue;
    }
    if (!skip(source, state, '{')) continue;
    options[key] = parseParts(source, state, true, type !== 'select' || allowPound);
    skip(source, state, '}');
  }
  return { type, name, offset, options };
}

function formatMessage(
  parts: MessagePart[],
  variables: LocalizedStringVariables,
  formatter: AnyFormatter,
  pound?: number,
): string {
  let result = '';
  for (const part of parts) {
    if (typeof part === 'string') result += part;
    else if (part.type === 'pound') result += pound == null ? '#' : formatter.number(pound);
    else if (part.type === 'argument') {
      const value = variables?.[part.name];
      result +=
        part.format === 'number' || typeof value === 'number'
          ? typeof value === 'number'
            ? formatter.number(value)
            : String(value ?? '')
          : String(value ?? '');
    } else if (part.type === 'select') {
      const value = String(variables?.[part.name] ?? 'other');
      const option = part.options[value] ?? part.options.other ?? [];
      result += formatMessage(option, variables, formatter, pound);
    } else {
      const count = Number(variables?.[part.name] ?? 0);
      const exact = part.options[`=${count}`];
      const adjusted = count - part.offset;
      const option =
        exact ??
        part.options[
          getPluralRules(formatter.locale, part.type === 'plural' ? 'cardinal' : 'ordinal').select(
            adjusted,
          )
        ] ??
        part.options.other ??
        [];
      result += formatMessage(option, variables, formatter, adjusted);
    }
  }
  return result;
}

function getPluralRules(locale: string, type: Intl.PluralRuleType) {
  const cacheKey = `${locale}:${type}`;
  let rules = pluralRulesCache.get(cacheKey);
  if (!rules) {
    rules = new Intl.PluralRules(locale, { type });
    pluralRulesCache.set(cacheKey, rules);
  }
  return rules;
}

const pluralRulesCache = new Map<string, Intl.PluralRules>();
const numberFormatCache = new Map<string, Intl.NumberFormat>();

function resolveString(value: DeferredString | undefined): string {
  return typeof value === 'function' ? value() : (value ?? '');
}

/** Formats messages and exposes locale-aware plural, number, and selection helpers. */
export class LocalizedStringFormatter<
  Key extends string = string,
  Message extends LocalizedString = string,
> {
  readonly #locale: string;
  readonly #dictionary: LocalizedStringDictionary<Key, Message>;

  constructor(locale: string, dictionary: LocalizedStringDictionary<Key, Message>) {
    this.#locale = locale;
    this.#dictionary = dictionary;
  }

  /** The locale this formatter formats messages for. */
  get locale(): string {
    return this.#locale;
  }

  /**
   * Formats a message. Function messages receive the variables and this formatter. String
   * messages support ICU MessageFormat arguments: `{name}`, `{n, number}`,
   * `{n, plural, =0 {...} one {# item} other {# items}}`, `{n, selectordinal, ...}` and
   * `{value, select, a {...} other {...}}`.
   */
  format(key: Key, variables?: LocalizedStringVariables): string {
    const message = this.#dictionary.getStringForLocale(key, this.#locale);
    if (typeof message === 'function') {
      return message(
        variables,
        this as unknown as LocalizedStringFormatter<string, LocalizedString>,
      );
    }
    return message.includes('{') || message.includes("'")
      ? formatMessage(parseMessage(message), variables, this as unknown as AnyFormatter)
      : message;
  }

  plural(
    count: number,
    options: Record<string, DeferredString>,
    type: Intl.PluralRuleType = 'cardinal',
  ): string {
    const exact = options[`=${count}`];
    if (exact != null) return resolveString(exact);
    const category = getPluralRules(this.#locale, type).select(count);
    return resolveString(options[category] ?? options.other);
  }

  number(value: number, options?: Intl.NumberFormatOptions): string {
    const cacheKey = `${this.#locale}:${JSON.stringify(options ?? {})}`;
    let formatter = numberFormatCache.get(cacheKey);
    if (!formatter) {
      formatter = new Intl.NumberFormat(this.#locale, options);
      numberFormatCache.set(cacheKey, formatter);
    }
    return formatter.format(value);
  }

  select(options: Record<string, DeferredString>, value: string): string {
    return resolveString(options[value] ?? options.other);
  }
}

const dictionaryCache = new WeakMap<object, LocalizedStringDictionary<string, LocalizedString>>();

/** Returns a stable dictionary for a static localized message object. */
export function useLocalizedStringDictionary<
  Key extends string = string,
  Message extends LocalizedString = string,
>(
  strings: LocalizedStrings<Key, Message>,
  packageName?: string,
): LocalizedStringDictionary<Key, Message> {
  const global = packageName
    ? LocalizedStringDictionary.getGlobalDictionaryForPackage<Key, Message>(packageName)
    : null;
  if (global) return global;
  let dictionary = dictionaryCache.get(strings);
  if (!dictionary) {
    dictionary = new LocalizedStringDictionary(
      strings,
      'en-US',
      packageName,
    ) as unknown as LocalizedStringDictionary<string, LocalizedString>;
    dictionaryCache.set(strings, dictionary);
  }
  return dictionary as unknown as LocalizedStringDictionary<Key, Message>;
}

/** Returns a formatter bound to the current I18nProvider locale. */
export function useLocalizedStringFormatter<
  Key extends string = string,
  Message extends LocalizedString = string,
>(
  strings: LocalizedStrings<Key, Message>,
  packageName?: string,
): LocalizedStringFormatter<Key, Message> {
  const { locale } = useLocale();
  const dictionary = useLocalizedStringDictionary(strings, packageName);
  return useMemo(() => new LocalizedStringFormatter(locale, dictionary), [dictionary, locale]);
}
