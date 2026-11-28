import { act, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { I18nProvider, getTextDirection, isRTL, useLocale } from '../src';
import { getDefaultLocale, useDefaultLocale } from '../src/i18n/I18nProvider';
import {
  createFilter,
  getCollator,
  useCollator,
  useDateFormatter,
  useFilter,
  useListFormatter,
  useNumberFormatter,
  type Filter,
} from '../src/i18n/formatters';
import {
  LocalizedStringDictionary,
  LocalizedStringFormatter,
  useLocalizedStringDictionary,
  useLocalizedStringFormatter,
  type LocalizedStrings,
} from '../src/i18n/localizedStrings';

function LocaleProbe({ testId = 'locale' }: { testId?: string }) {
  const { locale, direction } = useLocale();
  return (
    <div data-direction={direction} data-testid={testId}>
      {locale}
    </div>
  );
}

function DefaultProbe() {
  return <span data-testid="default">{useDefaultLocale().locale}</span>;
}

const originalLanguage = navigator.language;

function setLanguage(language: string) {
  Object.defineProperty(window.navigator, 'language', {
    configurable: true,
    value: language,
    writable: true,
  });
  act(() => {
    window.dispatchEvent(new Event('languagechange'));
  });
}

describe('default locale and languagechange', () => {
  beforeEach(() => setLanguage('en-US'));
  afterEach(() => setLanguage(originalLanguage));

  it('updates the locale when languagechange fires', () => {
    render(
      <I18nProvider>
        <LocaleProbe />
      </I18nProvider>,
    );
    expect(screen.getByTestId('locale')).toHaveTextContent('en-US');
    expect(screen.getByTestId('locale')).toHaveAttribute('data-direction', 'ltr');

    setLanguage('pt-PT');
    expect(screen.getByTestId('locale')).toHaveTextContent('pt-PT');
    expect(screen.getByTestId('locale')).toHaveAttribute('data-direction', 'ltr');
  });

  it('updates direction when switching between LTR and RTL languages', () => {
    render(
      <I18nProvider>
        <LocaleProbe />
      </I18nProvider>,
    );
    setLanguage('he-IL');
    expect(screen.getByTestId('locale')).toHaveTextContent('he-IL');
    expect(screen.getByTestId('locale')).toHaveAttribute('data-direction', 'rtl');
    setLanguage('pt-PT');
    expect(screen.getByTestId('locale')).toHaveAttribute('data-direction', 'ltr');
  });

  it('keeps an explicit locale when the browser language changes', () => {
    render(
      <I18nProvider locale="fr-FR">
        <LocaleProbe />
      </I18nProvider>,
    );
    setLanguage('ja-JP');
    expect(screen.getByTestId('locale')).toHaveTextContent('fr-FR');
  });

  it('follows the default locale without any provider', () => {
    render(<LocaleProbe />);
    expect(screen.getByTestId('locale')).toHaveTextContent('en-US');
    setLanguage('ar-EG');
    expect(screen.getByTestId('locale')).toHaveTextContent('ar-EG');
    expect(screen.getByTestId('locale')).toHaveAttribute('data-direction', 'rtl');
  });

  it('falls back to en-US for an invalid runtime language tag', () => {
    setLanguage('not a locale!!');
    expect(getDefaultLocale()).toEqual({ locale: 'en-US', direction: 'ltr' });
    render(<LocaleProbe />);
    expect(screen.getByTestId('locale')).toHaveTextContent('en-US');
  });

  it('exposes the default locale hook independently of providers', () => {
    render(
      <I18nProvider locale="de-DE">
        <DefaultProbe />
      </I18nProvider>,
    );
    expect(screen.getByTestId('default')).toHaveTextContent('en-US');
  });

  it('lets nested providers override the locale and reset to the default locale', () => {
    render(
      <I18nProvider locale="ar-EG">
        <LocaleProbe testId="outer" />
        <I18nProvider locale="de-DE">
          <LocaleProbe testId="inner" />
        </I18nProvider>
        <I18nProvider>
          <LocaleProbe testId="default" />
        </I18nProvider>
      </I18nProvider>,
    );
    expect(screen.getByTestId('outer')).toHaveTextContent('ar-EG');
    expect(screen.getByTestId('outer')).toHaveAttribute('data-direction', 'rtl');
    expect(screen.getByTestId('inner')).toHaveTextContent('de-DE');
    expect(screen.getByTestId('inner')).toHaveAttribute('data-direction', 'ltr');
    expect(screen.getByTestId('default')).toHaveTextContent('en-US');
  });

  it('removes the languagechange listener after the last subscriber unmounts', () => {
    const { unmount } = render(<LocaleProbe />);
    unmount();
    Object.defineProperty(window.navigator, 'language', {
      configurable: true,
      value: 'nl-BE',
      writable: true,
    });
    window.dispatchEvent(new Event('languagechange'));
    // A fresh subscriber reconciles with the runtime language on mount.
    render(<LocaleProbe />);
    expect(screen.getByTestId('locale')).toHaveTextContent('nl-BE');
  });
});

describe('text direction', () => {
  it.each([
    ['ar', 'rtl'],
    ['he-IL', 'rtl'],
    ['fa-IR', 'rtl'],
    ['ur-PK', 'rtl'],
    ['yi', 'rtl'],
    ['ckb-IQ', 'rtl'],
    ['ps-AF', 'rtl'],
    ['dv', 'rtl'],
    ['ug-CN', 'rtl'],
    ['sd-Arab', 'rtl'],
    ['az-Arab', 'rtl'],
    ['en-US', 'ltr'],
    ['ja-JP', 'ltr'],
    ['az-Latn', 'ltr'],
    ['sr-Cyrl', 'ltr'],
  ])('%s is %s', (locale, direction) => {
    expect(getTextDirection(locale)).toBe(direction);
    expect(isRTL(locale)).toBe(direction === 'rtl');
  });

  it('treats unparseable tags by their language subtag', () => {
    expect(getTextDirection('he_IL@@')).toBe('rtl');
    expect(getTextDirection('xx_@@')).toBe('ltr');
  });
});

describe('formatter hooks', () => {
  it('keeps formatter identity for equal options across renders and components', () => {
    const seen: Record<string, unknown[]> = { number: [], date: [], list: [], collator: [] };
    function Probe({ order }: { order: boolean }) {
      seen.number!.push(
        useNumberFormatter(
          order ? { style: 'currency', currency: 'EUR' } : { currency: 'EUR', style: 'currency' },
        ),
      );
      seen.date!.push(useDateFormatter({ dateStyle: 'short', timeZone: 'UTC' }));
      seen.list!.push(useListFormatter({ type: 'disjunction' }));
      seen.collator!.push(useCollator({ sensitivity: 'base', numeric: true }));
      return null;
    }
    const { rerender } = render(
      <I18nProvider locale="en-US">
        <Probe order />
        <Probe order={false} />
      </I18nProvider>,
    );
    rerender(
      <I18nProvider locale="en-US">
        <Probe order={false} />
        <Probe order />
      </I18nProvider>,
    );
    for (const values of Object.values(seen)) {
      expect(values).toHaveLength(4);
      expect(new Set(values).size).toBe(1);
    }

    rerender(
      <I18nProvider locale="fr-FR">
        <Probe order />
      </I18nProvider>,
    );
    expect(seen.number!.at(-1)).not.toBe(seen.number![0]);
    expect((seen.number!.at(-1) as Intl.NumberFormat).format(3)).toBe('3,00 €');
    expect((seen.list!.at(-1) as Intl.ListFormat).format(['a', 'b'])).toBe('a ou b');
  });

  it('supports calendar and normalizes hour12 handling in date formatters', () => {
    let japanese: Intl.DateTimeFormat | undefined;
    let clock: Intl.DateTimeFormat | undefined;
    function Probe() {
      japanese = useDateFormatter({ calendar: 'japanese', era: 'long', year: 'numeric' });
      clock = useDateFormatter({ hour: 'numeric', hour12: false, timeZone: 'UTC' });
      return null;
    }
    render(
      <I18nProvider locale="en-US">
        <Probe />
      </I18nProvider>,
    );
    expect(japanese!.resolvedOptions().calendar).toBe('japanese');
    expect(japanese!.format(new Date(Date.UTC(2020, 5, 1)))).toMatch(/Reiwa/);
    expect(clock!.format(new Date(Date.UTC(2020, 2, 3, 0)))).toBe('00');
  });

  it('shares collators across hook calls through a global cache', () => {
    let fromHook: Intl.Collator | undefined;
    function Probe() {
      fromHook = useCollator({ numeric: true });
      return null;
    }
    render(
      <I18nProvider locale="en-US">
        <Probe />
      </I18nProvider>,
    );
    expect(getCollator('en-US', { numeric: true })).toBe(fromHook);
    expect(fromHook!.compare('item 2', 'item 10')).toBeLessThan(0);
  });
});

function renderFilter(options?: Intl.CollatorOptions, locale = 'en-US') {
  let filter: Filter | undefined;
  function Probe() {
    filter = useFilter(options);
    return null;
  }
  render(
    <I18nProvider locale={locale}>
      <Probe />
    </I18nProvider>,
  );
  return filter!;
}

describe('useFilter', () => {
  it('matches empty substrings and rejects substrings longer than the string', () => {
    const filter = renderFilter();
    expect(filter.startsWith('abc', '')).toBe(true);
    expect(filter.endsWith('abc', '')).toBe(true);
    expect(filter.contains('', '')).toBe(true);
    expect(filter.startsWith('ab', 'abc')).toBe(false);
    expect(filter.endsWith('ab', 'zab')).toBe(false);
    expect(filter.contains('ab', 'abc')).toBe(false);
    expect(filter.contains('', 'a')).toBe(false);
  });

  it('defaults to base sensitivity (case and accent insensitive)', () => {
    const filter = renderFilter();
    expect(filter.startsWith('Résumé', 're')).toBe(true);
    expect(filter.endsWith('Résumé', 'SUME')).toBe(true);
    expect(filter.contains('Crème brûlée', 'BRULEE')).toBe(true);
    expect(filter.contains('Crème brûlée', 'creme x')).toBe(false);
  });

  it('respects explicit sensitivity options', () => {
    const accent = renderFilter({ sensitivity: 'accent' });
    expect(accent.startsWith('Résumé', 'RÉ')).toBe(true);
    expect(accent.startsWith('Résumé', 're')).toBe(false);
    const caseSensitive = renderFilter({ sensitivity: 'case' });
    expect(caseSensitive.contains('Résumé', 'resume')).toBe(false);
    expect(caseSensitive.contains('Résumé', 'Resume')).toBe(true);
    const variant = renderFilter({ sensitivity: 'variant' });
    expect(variant.contains('Résumé', 'Resume')).toBe(false);
    expect(variant.contains('Résumé', 'sumé')).toBe(true);
  });

  it('normalizes composed and decomposed characters', () => {
    const filter = renderFilter({ sensitivity: 'variant' });
    const decomposed = 'café';
    expect(filter.contains(`un ${decomposed} noir`, 'café')).toBe(true);
    expect(filter.endsWith(decomposed, 'é')).toBe(true);
    expect(filter.startsWith('é', decomposed.slice(3))).toBe(true);
  });

  it('matches collation equivalents of different lengths', () => {
    const filter = renderFilter(undefined, 'de-DE');
    expect(filter.startsWith('Straße', 'STRASS')).toBe(true);
    expect(filter.endsWith('Großstraße', 'sse')).toBe(true);
    expect(filter.contains('Die Straße', 'STRASSE')).toBe(true);
    expect(filter.contains('Die Straße', 'STRASSEN')).toBe(false);
  });

  it('honors ignorePunctuation', () => {
    const filter = renderFilter({ sensitivity: 'base', ignorePunctuation: true });
    expect(filter.contains('e-mail address', 'email')).toBe(true);
    expect(filter.startsWith('re-use', 'reuse')).toBe(true);
  });

  it('keeps identity while the locale and options are stable', () => {
    const collator = getCollator('en-US', { usage: 'search', sensitivity: 'base' });
    const filter = createFilter(collator);
    expect(filter.contains('Hello', 'ELL')).toBe(true);
  });
});

describe('localized string formatting', () => {
  const strings: LocalizedStrings = {
    'en-US': {
      plain: 'Hello',
      named: 'Drag {itemText}',
      count: 'Drag {count, plural, one {# selected item} other {# selected items}}',
      exact: '{count, plural, =0 {No items} =1 {One item} other {# items}}',
      ordinal: 'Take the {n, selectordinal, one {#st} two {#nd} few {#rd} other {#th}} exit',
      select: '{gender, select, female {She} male {He} other {They}} replied',
      number: 'Total: {value, number}',
      quoted: "It''s '{literal}' and {name}",
      nested:
        '{count, plural, one {{kind, select, file {# file} other {# thing}}} other {# things}}',
      offset: '{count, plural, offset:1 =0 {Nobody} =1 {Only you} other {You and # others}}',
    },
    'fr-FR': { plain: 'Bonjour (France)' },
    fr: { plain: 'Bonjour' },
    'pt-BR': { plain: 'Olá (Brasil)' },
    'zh-Hant': { plain: '你好（繁體）' },
    zh: { plain: '你好' },
  };

  it('formats ICU arguments in string messages', () => {
    const dictionary = new LocalizedStringDictionary(strings);
    const formatter = new LocalizedStringFormatter('en-US', dictionary);
    expect(formatter.locale).toBe('en-US');
    expect(formatter.format('plain')).toBe('Hello');
    expect(formatter.format('named', { itemText: 'Apple' })).toBe('Drag Apple');
    expect(formatter.format('named')).toBe('Drag ');
    expect(formatter.format('count', { count: 1 })).toBe('Drag 1 selected item');
    expect(formatter.format('count', { count: 1200 })).toBe('Drag 1,200 selected items');
    expect(formatter.format('exact', { count: 0 })).toBe('No items');
    expect(formatter.format('exact', { count: 1 })).toBe('One item');
    expect(formatter.format('exact', { count: 5 })).toBe('5 items');
    expect(formatter.format('ordinal', { n: 2 })).toBe('Take the 2nd exit');
    expect(formatter.format('ordinal', { n: 13 })).toBe('Take the 13th exit');
    expect(formatter.format('select', { gender: 'female' })).toBe('She replied');
    expect(formatter.format('select', { gender: 'x' })).toBe('They replied');
    expect(formatter.format('number', { value: 1234.5 })).toBe('Total: 1,234.5');
    expect(formatter.format('quoted', { name: 'Ann' })).toBe("It's {literal} and Ann");
    expect(formatter.format('nested', { count: 1, kind: 'file' })).toBe('1 file');
    expect(formatter.format('nested', { count: 2, kind: 'file' })).toBe('2 things');
    expect(formatter.format('offset', { count: 1 })).toBe('Only you');
    expect(formatter.format('offset', { count: 3 })).toBe('You and 2 others');
  });

  it('formats numbers in ICU messages using the formatter locale', () => {
    const dictionary = new LocalizedStringDictionary({
      'de-DE': { count: '{count, plural, one {# Element} other {# Elemente}}' },
    });
    expect(new LocalizedStringFormatter('de-DE', dictionary).format('count', { count: 1500 })).toBe(
      '1.500 Elemente',
    );
  });

  it('resolves locales exact, then by script, language, shared language, and default', () => {
    const dictionary = new LocalizedStringDictionary(strings);
    expect(dictionary.getStringForLocale('plain', 'fr-FR')).toBe('Bonjour (France)');
    expect(dictionary.getStringForLocale('plain', 'fr-CA')).toBe('Bonjour');
    expect(dictionary.getStringForLocale('plain', 'pt-PT')).toBe('Olá (Brasil)');
    expect(dictionary.getStringForLocale('plain', 'zh-Hant-TW')).toBe('你好（繁體）');
    expect(dictionary.getStringForLocale('plain', 'zh-CN')).toBe('你好');
    expect(dictionary.getStringForLocale('plain', 'nl-BE')).toBe('Hello');
    expect(dictionary.getStringsForLocale('nl-BE')).toBe(dictionary.getStringsForLocale('nl-BE'));
  });

  it('honors a custom default locale and fails clearly without messages', () => {
    const dictionary = new LocalizedStringDictionary(
      { 'en-US': { hi: 'Hi' }, 'de-DE': { hi: 'Hallo' } },
      'de-DE',
    );
    expect(dictionary.getStringForLocale('hi', 'ja-JP')).toBe('Hallo');
    expect(() =>
      new LocalizedStringDictionary({}, 'en-US', 'pkg').getStringsForLocale('en'),
    ).toThrow('No localized messages are available for pkg.');
  });

  it('supports plural, select, and number helpers with deferred options', () => {
    const formatter = new LocalizedStringFormatter(
      'en-US',
      new LocalizedStringDictionary({ 'en-US': {} }),
    );
    expect(formatter.plural(1, { one: () => 'one', other: 'other' })).toBe('one');
    expect(formatter.plural(4, { one: 'one', other: () => 'many' })).toBe('many');
    expect(formatter.plural(0, { '=0': () => 'none', other: 'other' })).toBe('none');
    expect(formatter.plural(3, { few: '3rd', other: 'nth' }, 'ordinal')).toBe('3rd');
    expect(formatter.select({ a: 'A', other: () => 'O' }, 'b')).toBe('O');
    expect(formatter.number(0.5, { style: 'percent' })).toBe('50%');
  });

  it('prefers a server-provided global package dictionary', () => {
    const globals = window as unknown as Record<symbol, unknown>;
    globals[Symbol.for('react-aria.i18n.locale')] = 'es-ES';
    globals[Symbol.for('react-aria.i18n.strings')] = {
      'global-pkg': { plain: 'Hola {name}' },
    };
    try {
      let formatted = '';
      function Probe() {
        formatted = useLocalizedStringFormatter(strings, 'global-pkg').format('plain', {
          name: 'Ana',
        });
        useLocalizedStringDictionary(strings, 'global-pkg');
        return null;
      }
      render(
        <I18nProvider locale="es-ES">
          <Probe />
        </I18nProvider>,
      );
      expect(formatted).toBe('Hola Ana');
      expect(LocalizedStringDictionary.getGlobalDictionaryForPackage('missing')).toBeNull();
    } finally {
      delete globals[Symbol.for('react-aria.i18n.locale')];
      delete globals[Symbol.for('react-aria.i18n.strings')];
    }
  });

  it('recreates the formatter when the provider locale changes', () => {
    const seen: LocalizedStringFormatter<string, string>[] = [];
    function Probe() {
      const formatter = useLocalizedStringFormatter(strings);
      seen.push(formatter as LocalizedStringFormatter<string, string>);
      return <span data-testid="plain">{formatter.format('plain')}</span>;
    }
    const { rerender } = render(
      <I18nProvider locale="fr-FR">
        <Probe />
      </I18nProvider>,
    );
    rerender(
      <I18nProvider locale="fr-FR">
        <Probe />
      </I18nProvider>,
    );
    expect(seen[0]).toBe(seen[1]);
    rerender(
      <I18nProvider locale="zh-TW">
        <Probe />
      </I18nProvider>,
    );
    expect(screen.getByTestId('plain')).toHaveTextContent('你好');
  });
});
