/*
 * Behavior modeled on `@internationalized/number` (NumberParser) and React Stately's number
 * utilities, Copyright 2020 Adobe, licensed under the Apache License 2.0. Rewritten for
 * preact-a11y without the dependency.
 */

const NUMBERING_SYSTEMS = ['latn', 'arab', 'hanidec', 'deva', 'beng', 'fullwide'] as const;
const MINUS_SIGNS = /[-−‒–﹣－]/g;
const SPACES = /[\s   ]/g;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface Symbols {
  decimal: string;
  group: string | undefined;
  minusSign: string | undefined;
  plusSign: string | undefined;
  literals: string[];
  digits: Map<string, string>;
  numberingSystem: string;
}

function getSymbols(locale: string, options: Intl.NumberFormatOptions, system?: string): Symbols {
  const formatter = new Intl.NumberFormat(locale, {
    ...options,
    ...(system ? { numberingSystem: system } : {}),
    // Show every symbol so it can be stripped from user input.
    signDisplay: 'always',
    useGrouping: true,
    minimumFractionDigits: 1,
    maximumFractionDigits: Math.max(1, options.maximumFractionDigits ?? 1),
  });
  const numberingSystem = formatter.resolvedOptions().numberingSystem;
  const negative = formatter.formatToParts(-10000.1);
  const positive = formatter.formatToParts(10000.1);
  const all = [...negative, ...positive];
  const literals = new Set<string>();
  for (const part of all) {
    if (
      part.type === 'currency' ||
      part.type === 'unit' ||
      part.type === 'percentSign' ||
      part.type === 'literal' ||
      part.type === 'compact' ||
      part.type === 'exponentSeparator'
    ) {
      const value = part.value.trim();
      if (value) literals.add(value);
    }
  }
  // Currency codes, names, and symbols are all accepted when typing a currency value.
  if (options.style === 'currency' && options.currency) {
    for (const currencyDisplay of ['symbol', 'narrowSymbol', 'code', 'name'] as const) {
      try {
        const parts = new Intl.NumberFormat(locale, { ...options, currencyDisplay }).formatToParts(
          -10000.1,
        );
        for (const part of parts) {
          if (part.type === 'currency' && part.value.trim()) literals.add(part.value.trim());
        }
      } catch {
        // Unsupported currencyDisplay in this runtime.
      }
    }
  }
  const digitFormatter = new Intl.NumberFormat(locale, {
    useGrouping: false,
    numberingSystem,
  });
  const digits = new Map(
    Array.from({ length: 10 }, (_, digit) => [digitFormatter.format(digit), String(digit)]),
  );
  return {
    decimal: all.find((part) => part.type === 'decimal')?.value ?? '.',
    group: all.find((part) => part.type === 'group')?.value,
    minusSign: negative.find((part) => part.type === 'minusSign')?.value,
    plusSign: positive.find((part) => part.type === 'plusSign')?.value,
    // Longest literals first so `US$` is removed before `$`. (`toSorted` needs ES2023.)
    // oxlint-disable-next-line unicorn/no-array-sort
    literals: Array.from(literals).sort((a, b) => b.length - a.length),
    digits,
    numberingSystem,
  };
}

/** Parses localized number strings, including currency, percent, and unit formats. */
export class NumberParser {
  private locale: string;
  private options: Intl.NumberFormatOptions;
  private cache = new Map<string, Symbols>();

  constructor(locale: string, options: Intl.NumberFormatOptions = {}) {
    this.locale = locale;
    this.options = options;
  }

  private symbols(system?: string): Symbols {
    const key = system ?? '';
    let symbols = this.cache.get(key);
    if (!symbols) {
      symbols = getSymbols(this.locale, this.options, system);
      this.cache.set(key, symbols);
    }
    return symbols;
  }

  /** Returns the numbering system used by the digits in `value` (defaults to the locale's). */
  getNumberingSystem(value: string): string {
    const base = this.symbols();
    if (hasDigits(value, base)) return base.numberingSystem;
    for (const system of NUMBERING_SYSTEMS) {
      const symbols = this.symbols(system);
      if (hasDigits(value, symbols)) return symbols.numberingSystem;
    }
    return base.numberingSystem;
  }

  private symbolsFor(value: string): Symbols {
    const base = this.symbols();
    const system = this.getNumberingSystem(value);
    return system === base.numberingSystem ? base : this.symbols(system);
  }

  private normalize(value: string, symbols: Symbols): { text: string; negative: boolean } {
    let text = value.trim();
    let negative = false;
    // Accounting format: (1,234.00)
    if (/^\(.*\)$/.test(text)) {
      negative = true;
      text = text.slice(1, -1);
    }
    for (const literal of symbols.literals) text = text.split(literal).join('');
    for (const [localized, latin] of symbols.digits) text = text.split(localized).join(latin);
    if (symbols.minusSign) text = text.split(symbols.minusSign).join('-');
    if (symbols.plusSign) text = text.split(symbols.plusSign).join('+');
    text = text.replace(MINUS_SIGNS, '-');
    // Strip directional marks used by RTL locales.
    text = text.replace(/[‎‏؜]/g, '');
    if (symbols.group) {
      const group = symbols.group.replace(SPACES, ' ');
      if (group.trim() === '') text = text.replace(SPACES, '');
      else text = text.replace(new RegExp(escapeRegExp(group), 'g'), '');
    }
    text = text.replace(SPACES, '');
    if (symbols.decimal !== '.') {
      text = text.replace(new RegExp(escapeRegExp(symbols.decimal), 'g'), '.');
    }
    if (text.startsWith('+')) text = text.slice(1);
    if (text.startsWith('-')) {
      negative = !negative;
      text = text.slice(1);
    }
    return { text, negative };
  }

  /** Parses `value`, returning `NaN` when it is not a number. */
  parse(value: string): number {
    const symbols = this.symbolsFor(value);
    const { text, negative } = this.normalize(value, symbols);
    if (!/^(\d+\.?\d*|\.\d+)$/.test(text)) return NaN;
    let number = Number(text) * (negative ? -1 : 1);
    if (!Number.isFinite(number)) return NaN;
    if (this.options.style === 'percent') {
      // Avoid floating point artifacts such as 0.29 / 100.
      number = Number((number / 100).toPrecision(15));
    }
    if (Object.is(number, -0)) number = 0;
    return number;
  }

  /** Whether `value` could become a valid number with further typing. */
  isValidPartialNumber(value: string, minValue = -Infinity): boolean {
    const symbols = this.symbolsFor(value);
    const { text, negative } = this.normalize(value, symbols);
    if (negative && minValue >= 0) return false;
    if (value.trim() !== '' && text === '' && !negative) {
      // Only symbols (e.g. "$") remain, which is a valid start.
      return true;
    }
    if (text === '') return true;
    if (this.options.maximumFractionDigits === 0 && text.includes('.')) return false;
    return /^\d*\.?\d*$/.test(text);
  }
}

function hasDigits(value: string, symbols: Symbols): boolean {
  for (const [localized, latin] of symbols.digits) {
    if (localized !== latin && value.includes(localized)) return true;
  }
  if (symbols.numberingSystem === 'latn') return /\d/.test(value);
  return false;
}

export function clamp(value: number, min = -Infinity, max = Infinity): number {
  return Math.min(Math.max(value, min), max);
}

export function roundToStepPrecision(value: number, step: number): number {
  let precision = 0;
  const stepString = step.toString();
  const eIndex = stepString.toLowerCase().indexOf('e-');
  if (eIndex > 0) {
    precision = Math.abs(Math.floor(Math.log10(Math.abs(step)))) + eIndex;
  } else {
    const pointIndex = stepString.indexOf('.');
    if (pointIndex >= 0) precision = stepString.length - pointIndex;
  }
  if (precision <= 0) return value;
  const pow = Math.pow(10, precision);
  return Math.round(value * pow) / pow;
}

/** Snaps `value` to the nearest step from `min`, clamped within `min` and `max`. */
export function snapValueToStep(
  value: number,
  min: number | undefined,
  max: number | undefined,
  step: number,
): number {
  const minimum = Number(min);
  const maximum = Number(max);
  const remainder = (value - (Number.isNaN(minimum) ? 0 : minimum)) % step;
  let snapped = roundToStepPrecision(
    Math.abs(remainder) * 2 >= step
      ? value + Math.sign(remainder) * (step - Math.abs(remainder))
      : value - remainder,
    step,
  );
  if (!Number.isNaN(minimum)) {
    if (snapped < minimum) snapped = minimum;
    else if (!Number.isNaN(maximum) && snapped > maximum) {
      snapped = minimum + Math.floor(roundToStepPrecision((maximum - minimum) / step, step)) * step;
    }
  } else if (!Number.isNaN(maximum) && snapped > maximum) {
    snapped = Math.floor(roundToStepPrecision(maximum / step, step)) * step;
  }
  return roundToStepPrecision(snapped, step);
}

/** Adds or subtracts two decimals without floating point drift. */
export function handleDecimalOperation(operator: '-' | '+', left: number, right: number): number {
  let result = operator === '+' ? left + right : left - right;
  if (left % 1 !== 0 || right % 1 !== 0) {
    const leftDigits = left.toString().split('.')[1]?.length ?? 0;
    const rightDigits = right.toString().split('.')[1]?.length ?? 0;
    const multiplier = Math.pow(10, Math.max(leftDigits, rightDigits));
    const a = Math.round(left * multiplier);
    const b = Math.round(right * multiplier);
    result = (operator === '+' ? a + b : a - b) / multiplier;
  }
  return result;
}
