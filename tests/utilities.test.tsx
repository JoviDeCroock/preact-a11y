import { act, render, screen } from '@testing-library/preact';
import { useEffect } from 'preact/hooks';
import { describe, expect, it, vi } from 'vitest';
import {
  SSRProvider,
  VisuallyHidden,
  chain,
  mergeProps,
  mergeRefs,
  useId,
  useIsSSR,
  useObjectRef,
} from '../src';
import { filterDOMProps } from '../src/utils/filterDOMProps';
import { isVirtualClick, isVirtualPointerEvent } from '../src/utils/isVirtualEvent';
import { openLink } from '../src/utils/openLink';
import { isAndroid, isChrome, isIOS, isMac, isWebKit } from '../src/utils/platform';

function Ids() {
  return (
    <output data-custom={useId('custom-id')} data-generated={useId()}>
      IDs
    </output>
  );
}

describe('framework utilities', () => {
  it('chains callbacks in order with shared arguments', () => {
    const calls: string[] = [];
    const callback = chain<[string]>(
      (value) => calls.push(`first:${value}`),
      undefined,
      (value) => calls.push(`second:${value}`),
    );

    callback('value');
    expect(calls).toEqual(['first:value', 'second:value']);
  });

  it('merges lowercase DOM event handlers instead of replacing them', () => {
    for (const key of ['oncompositionstart', 'oncompositionend', 'onfocusin', 'onpointerenter']) {
      const calls: string[] = [];
      const merged = mergeProps<Record<string, unknown>>(
        { [key]: () => calls.push('first') },
        { [key]: () => calls.push('second') },
      );
      (merged[key] as () => void)();
      expect(calls).toEqual(['first', 'second']);
    }
  });

  it('provides stable generated and caller-defined ids', () => {
    const { rerender } = render(<Ids />);
    const output = screen.getByRole('status');
    const generated = output.getAttribute('data-generated');
    rerender(<Ids />);

    expect(output).toHaveAttribute('data-custom', 'custom-id');
    expect(generated).toMatch(/^preact-a11y-/);
    expect(output).toHaveAttribute('data-generated', generated);
  });

  it('synchronizes Preact object and callback refs', () => {
    const callbackRef = vi.fn();
    function RefTarget() {
      const objectRef = useObjectRef<HTMLButtonElement>(callbackRef);
      return <button ref={objectRef}>Ref target</button>;
    }
    const { unmount } = render(<RefTarget />);
    const button = screen.getByRole('button', { name: 'Ref target' });
    expect(callbackRef).toHaveBeenCalledWith(button);
    unmount();
    expect(callbackRef).toHaveBeenLastCalledWith(null);
  });

  it('reports the initial SSR-compatible pass before hydration effects', () => {
    const values: boolean[] = [];
    function Probe() {
      const isSSR = useIsSSR();
      values.push(isSSR);
      return <output>{String(isSSR)}</output>;
    }
    render(
      <SSRProvider>
        <Probe />
      </SSRProvider>,
    );

    expect(values[0]).toBe(true);
    expect(values.at(-1)).toBe(false);
  });
});

describe('test environment', () => {
  let mounted = false;
  let cleaned = false;
  function Effect() {
    useEffect(
      () => () => {
        cleaned = true;
      },
      [],
    );
    return null;
  }

  it('mounts a component with a passive effect', () => {
    render(<Effect />);
    mounted = true;
  });

  it('runs its unmount cleanup before the next test starts', () => {
    // Preact 11 defers it until after paint; tests/setup.ts flushes it inside act().
    expect(cleaned).toBe(mounted);
  });
});

describe('prop and ref utilities', () => {
  it('skips nullish sources, chains handlers, joins classes, merges styles, and combines refs', () => {
    const calls: string[] = [];
    const first = { current: null as unknown };
    const second = vi.fn();
    const merged = mergeProps<Record<string, unknown>>(
      { onClick: () => calls.push('a'), className: 'a', style: { color: 'red' }, ref: first },
      null,
      undefined,
      {
        onClick: () => calls.push('b'),
        className: 'b',
        style: { margin: 0 },
        ref: second,
        id: undefined,
      },
      { id: 'kept' },
    );
    (merged.onClick as () => void)();
    (merged.ref as (value: unknown) => void)('node');
    expect(calls).toEqual(['a', 'b']);
    expect(merged.className).toBe('a b');
    expect(merged.style).toEqual({ color: 'red', margin: 0 });
    expect(first.current).toBe('node');
    expect(second).toHaveBeenCalledWith('node');
    expect(merged.id).toBe('kept');
  });

  it('honors callback ref cleanups when merging refs', () => {
    const cleanup = vi.fn();
    const objectRef = { current: null as string | null };
    const callback = vi.fn(() => cleanup);
    const merged = mergeRefs<string>(objectRef, callback);
    const dispose = merged('node');
    expect(objectRef.current).toBe('node');
    expect(typeof dispose).toBe('function');
    (dispose as () => void)();
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(objectRef.current).toBeNull();
    // Without cleanups, refs are reset by Preact calling the merged ref with null.
    expect(mergeRefs<string>(objectRef)('other')).toBeUndefined();
  });

  it('keeps the object ref value when the forwarded ref changes', () => {
    let objectRef: { current: HTMLButtonElement | null } | undefined;
    function Target({ forwarded }: { forwarded: (value: HTMLButtonElement | null) => void }) {
      objectRef = useObjectRef<HTMLButtonElement>(forwarded);
      return <button ref={objectRef}>Target</button>;
    }
    const firstRef = vi.fn();
    const secondRef = vi.fn();
    const { rerender } = render(<Target forwarded={firstRef} />);
    const button = screen.getByRole('button');
    rerender(<Target forwarded={secondRef} />);
    expect(objectRef?.current).toBe(button);
    expect(secondRef).toHaveBeenCalledWith(button);
  });

  it('filters DOM props by group', () => {
    const props = {
      id: 'x',
      'data-state': 'on',
      'aria-label': 'Label',
      href: '/a',
      lang: 'en',
      onPress: () => {},
      custom: 1,
    };
    expect(filterDOMProps(props)).toEqual({ id: 'x', 'data-state': 'on' });
    expect(filterDOMProps(props, { labelable: true, isLink: true, global: true })).toEqual({
      id: 'x',
      'data-state': 'on',
      'aria-label': 'Label',
      href: '/a',
      lang: 'en',
    });
    expect(filterDOMProps(props, { propNames: new Set(['custom']) })).toMatchObject({ custom: 1 });
  });

  it('detects platforms from the user agent', () => {
    const platform = vi.spyOn(window.navigator, 'platform', 'get').mockReturnValue('iPhone');
    expect(isIOS()).toBe(true);
    expect(isMac()).toBe(false);
    platform.mockReturnValue('MacIntel');
    expect(isMac()).toBe(true);
    platform.mockRestore();
    const agent = vi
      .spyOn(window.navigator, 'userAgent', 'get')
      .mockReturnValue('Mozilla/5.0 (Linux; Android 14) Chrome/120');
    expect(isAndroid()).toBe(true);
    expect(isChrome()).toBe(true);
    expect(isWebKit()).toBe(false);
    agent.mockRestore();
  });

  it('distinguishes virtual clicks and pointer events', () => {
    expect(isVirtualClick(new MouseEvent('click', { detail: 0 }))).toBe(true);
    expect(isVirtualClick(new MouseEvent('click', { detail: 1 }))).toBe(false);
    expect(isVirtualPointerEvent(new PointerEvent('pointerdown', { width: 0, height: 0 }))).toBe(
      true,
    );
    expect(isVirtualPointerEvent(new PointerEvent('pointerdown'))).toBe(false);
  });

  it('opens links with modifiers while flagging the synthetic click', () => {
    const link = document.createElement('a');
    link.href = '#open';
    document.body.append(link);
    const seen: Array<[boolean, boolean]> = [];
    link.addEventListener('click', (event) => {
      event.preventDefault();
      seen.push([event.metaKey, openLink.isOpening]);
    });
    openLink(link, { metaKey: true });
    expect(seen).toEqual([[true, true]]);
    expect(openLink.isOpening).toBe(false);
    expect(document.activeElement).toBe(link);
    link.remove();
  });
});

describe('VisuallyHidden', () => {
  it('hides content visually while keeping it in the accessibility tree', () => {
    render(
      <VisuallyHidden elementType="div" id="hidden" style={{ color: 'red' }}>
        Hidden label
      </VisuallyHidden>,
    );
    const el = screen.getByText('Hidden label');
    expect(el.tagName).toBe('DIV');
    expect(el).toHaveAttribute('id', 'hidden');
    expect(el.style.position).toBe('absolute');
    expect(el.style.width).toBe('1px');
    expect(el.style.color).toBe('red');
  });

  it('becomes visible while focus is within when focusable', () => {
    render(
      <VisuallyHidden isFocusable>
        <a href="#main">Skip to content</a>
      </VisuallyHidden>,
    );
    const link = screen.getByRole('link');
    const container = link.parentElement!;
    expect(container.style.position).toBe('absolute');
    act(() => link.focus());
    expect(container.style.position).toBe('');
    act(() => link.blur());
    expect(container.style.position).toBe('absolute');
  });
});
