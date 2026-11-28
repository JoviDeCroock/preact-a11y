import { render } from '@testing-library/preact';
import { createRef } from 'preact';
import { describe, expect, it } from 'vitest';
import {
  ListDropTargetDelegate,
  ListKeyboardDelegate,
  type CollectionKey,
  type CollectionLike,
  type CollectionNode,
} from '../src';

class TestCollection implements CollectionLike<string> {
  constructor(private nodes: CollectionNode<string>[]) {}

  *[Symbol.iterator]() {
    yield* this.nodes;
  }

  getItem(key: CollectionKey) {
    return this.nodes.find((item) => item.key === key);
  }

  getKeyAfter(key: CollectionKey) {
    const index = this.nodes.findIndex((item) => item.key === key);
    return this.nodes[index + 1]?.key ?? null;
  }

  getKeyBefore(key: CollectionKey) {
    const index = this.nodes.findIndex((item) => item.key === key);
    return this.nodes[index - 1]?.key ?? null;
  }

  getFirstKey() {
    return this.nodes[0]?.key ?? null;
  }

  getLastKey() {
    return this.nodes.at(-1)?.key ?? null;
  }
}

function rect(x: number, y: number, width = 100, height = 30): DOMRect {
  return {
    x,
    y,
    width,
    height,
    top: y,
    left: x,
    right: x + width,
    bottom: y + height,
    toJSON: () => ({}),
  };
}

const validTarget = () => true;

function CollectionDOM({
  elementRef,
}: {
  elementRef: ReturnType<typeof createRef<HTMLDivElement>>;
}) {
  return (
    <div ref={elementRef}>
      <div data-key="alpha">Alpha</div>
      <div data-key="bravo">Bravo</div>
      <div data-key="charlie">Charlie</div>
      <div data-key="delta">Delta</div>
    </div>
  );
}

describe('collection delegates', () => {
  it('navigates, skips disabled items, handles RTL, and performs collated search', () => {
    const collection = new TestCollection([
      { key: 'alpha', type: 'item', textValue: 'Alpha' },
      { key: 'bravo', type: 'item', textValue: 'Bravo', props: { isDisabled: true } },
      { key: 'charlie', type: 'item', textValue: 'Charlie' },
    ]);
    const ref = createRef<HTMLDivElement>();
    render(<CollectionDOM elementRef={ref} />);
    const delegate = new ListKeyboardDelegate({
      collection,
      ref,
      collator: new Intl.Collator('en', { sensitivity: 'base' }),
    });

    expect(delegate.getNextKey('alpha')).toBe('charlie');
    expect(delegate.getPreviousKey('charlie')).toBe('alpha');
    expect(delegate.getNextKey('alpha', { includeDisabled: true })).toBe('bravo');
    expect(delegate.getFirstKey()).toBe('alpha');
    expect(delegate.getLastKey()).toBe('charlie');
    expect(delegate.getKeyForSearch('ch')).toBe('charlie');

    const rtl = new ListKeyboardDelegate({
      collection,
      ref,
      direction: 'rtl',
      orientation: 'horizontal',
    });
    expect(rtl.getKeyRightOf('charlie')).toBe('alpha');
    expect(rtl.getKeyLeftOf('alpha')).toBe('charlie');
  });

  it('uses DOM geometry for two-dimensional grid navigation', () => {
    const collection = new TestCollection([
      { key: 'alpha', type: 'item' },
      { key: 'bravo', type: 'item' },
      { key: 'charlie', type: 'item' },
      { key: 'delta', type: 'item' },
    ]);
    const ref = createRef<HTMLDivElement>();
    const { container } = render(<CollectionDOM elementRef={ref} />);
    const elements = [...container.querySelectorAll<HTMLElement>('[data-key]')];
    const rectangles = [rect(0, 0), rect(120, 0), rect(0, 40), rect(120, 40)];
    elements.forEach((element, index) => {
      element.getBoundingClientRect = () => rectangles[index]!;
    });
    const delegate = new ListKeyboardDelegate({ collection, ref, layout: 'grid' });

    expect(delegate.getKeyRightOf('alpha')).toBe('bravo');
    expect(delegate.getKeyBelow('alpha')).toBe('charlie');
    expect(delegate.getKeyLeftOf('delta')).toBe('charlie');
    expect(delegate.getKeyAbove('delta')).toBe('bravo');
  });

  it('maps pointer positions to before, on, after, and root targets', () => {
    const collection = new TestCollection([
      { key: 'alpha', type: 'item' },
      { key: 'bravo', type: 'item' },
    ]);
    const ref = createRef<HTMLDivElement>();
    const { container } = render(<CollectionDOM elementRef={ref} />);
    const [alpha, bravo] = [...container.querySelectorAll<HTMLElement>('[data-key]')];
    alpha!.getBoundingClientRect = () => rect(0, 0);
    bravo!.getBoundingClientRect = () => rect(0, 40);
    const delegate = new ListDropTargetDelegate(collection, ref);

    expect(delegate.getDropTargetFromPoint(20, 2, validTarget)).toEqual({
      type: 'item',
      key: 'alpha',
      dropPosition: 'before',
    });
    expect(delegate.getDropTargetFromPoint(20, 15, validTarget)).toEqual({
      type: 'item',
      key: 'alpha',
      dropPosition: 'on',
    });
    expect(delegate.getDropTargetFromPoint(20, 29, validTarget)).toEqual({
      type: 'item',
      key: 'alpha',
      dropPosition: 'after',
    });
    expect(
      delegate.getDropTargetFromPoint(20, 10, (target) => target.dropPosition !== 'on'),
    ).toEqual({ type: 'item', key: 'alpha', dropPosition: 'before' });
    expect(delegate.getDropTargetFromPoint(20, 100, validTarget)).toEqual({
      type: 'item',
      key: 'bravo',
      dropPosition: 'after',
    });

    const empty = new ListDropTargetDelegate(new TestCollection([]), ref);
    expect(empty.getDropTargetFromPoint(0, 0, validTarget)).toEqual({ type: 'root' });
  });

  it('skips sections, honors disabledBehavior and supports the positional constructor', () => {
    const collection = new TestCollection([
      { key: 'section', type: 'section' },
      { key: 'alpha', type: 'item', textValue: 'Alpha' },
      { key: 'bravo', type: 'item', textValue: 'Bravo' },
      {
        key: 'charlie',
        type: 'item',
        textValue: 'Charlie',
        props: { disabledBehavior: 'selection', isDisabled: true },
      },
    ]);
    const ref = createRef<HTMLDivElement>();
    render(<CollectionDOM elementRef={ref} />);
    const positional = new ListKeyboardDelegate(collection, new Set(['bravo']), ref);
    expect(positional.getFirstKey()).toBe('alpha');
    expect(positional.getNextKey('alpha')).toBe('charlie');
    expect(positional.getKeyRightOf('alpha')).toBeNull();
    expect(positional.getKeyForSearch('a')).toBeNull();

    const selectionOnly = new ListKeyboardDelegate({
      collection,
      ref,
      disabledKeys: new Set(['bravo']),
      disabledBehavior: 'selection',
      collator: new Intl.Collator('en', { sensitivity: 'base' }),
    });
    expect(selectionOnly.getNextKey('alpha')).toBe('bravo');
    expect(selectionOnly.getKeyAbove('alpha')).toBeNull();
    expect(selectionOnly.getKeyBelow('bravo')).toBe('charlie');
    expect(selectionOnly.getKeyForSearch('b', 'alpha')).toBe('bravo');
    expect(selectionOnly.getKeyForSearch('zz')).toBeNull();

    const horizontal = new ListKeyboardDelegate({ collection, ref, orientation: 'horizontal' });
    expect(horizontal.getKeyRightOf('alpha')).toBe('bravo');
    expect(horizontal.getKeyLeftOf('bravo')).toBe('alpha');
  });

  it('pages by the visible size of the container', () => {
    const collection = new TestCollection(
      ['alpha', 'bravo', 'charlie', 'delta'].map((key) => ({ key, type: 'item' })),
    );
    const ref = createRef<HTMLDivElement>();
    const { container } = render(<CollectionDOM elementRef={ref} />);
    const elements = [...container.querySelectorAll<HTMLElement>('[data-key]')];
    elements.forEach((element, index) => {
      element.getBoundingClientRect = () => rect(0, index * 30);
    });
    Object.defineProperty(ref.current!, 'clientHeight', { value: 60, configurable: true });
    const delegate = new ListKeyboardDelegate({ collection, ref });
    expect(delegate.getKeyPageBelow('alpha')).toBe('charlie');
    expect(delegate.getKeyPageAbove('delta')).toBe('bravo');
    expect(delegate.getKeyPageBelow('missing')).toBe('delta');
    expect(delegate.getKeyPageAbove('missing')).toBe('alpha');
  });

  it('maps horizontal and RTL grid drop targets', () => {
    const collection = new TestCollection([
      { key: 'alpha', type: 'item' },
      { key: 'bravo', type: 'item' },
    ]);
    const ref = createRef<HTMLDivElement>();
    const { container } = render(<CollectionDOM elementRef={ref} />);
    const [alpha, bravo] = [...container.querySelectorAll<HTMLElement>('[data-key]')];
    alpha!.getBoundingClientRect = () => rect(0, 0);
    bravo!.getBoundingClientRect = () => rect(100, 0);
    const horizontal = new ListDropTargetDelegate(collection, ref, { orientation: 'horizontal' });
    expect(horizontal.getDropTargetFromPoint(2, 10, validTarget)).toMatchObject({
      key: 'alpha',
      dropPosition: 'before',
    });
    // In an RTL grid the first item is laid out on the right.
    alpha!.getBoundingClientRect = () => rect(100, 0);
    bravo!.getBoundingClientRect = () => rect(0, 0);
    const rtl = new ListDropTargetDelegate(collection, ref, {
      layout: 'grid',
      direction: 'rtl',
    });
    // Alpha's visual left edge is its logical end.
    expect(rtl.getDropTargetFromPoint(102, 10, validTarget)).toMatchObject({
      key: 'alpha',
      dropPosition: 'after',
    });
    alpha!.getBoundingClientRect = () => rect(0, 0);
    bravo!.getBoundingClientRect = () => rect(100, 0);
    // Without valid "on" targets the midpoint decides between before and after.
    const between = new ListDropTargetDelegate(collection, ref);
    expect(
      between.getDropTargetFromPoint(50, 25, (target) => target.dropPosition !== 'on'),
    ).toMatchObject({ key: 'alpha', dropPosition: 'after' });
    // Like React Aria, an item that accepts no position stays the target so the drop is
    // cancelled instead of silently falling through to the root.
    expect(between.getDropTargetFromPoint(50, 25, () => false)).toEqual({
      type: 'item',
      key: 'alpha',
      dropPosition: 'on',
    });
  });

  it('only returns RTL edge positions that the collection accepts', () => {
    const collection = new TestCollection([
      { key: 'alpha', type: 'item' },
      { key: 'bravo', type: 'item' },
    ]);
    const ref = createRef<HTMLDivElement>();
    const { container } = render(<CollectionDOM elementRef={ref} />);
    const [alpha, bravo] = [...container.querySelectorAll<HTMLElement>('[data-key]')];
    alpha!.getBoundingClientRect = () => rect(100, 0);
    bravo!.getBoundingClientRect = () => rect(0, 0);
    const rtl = new ListDropTargetDelegate(collection, ref, {
      orientation: 'horizontal',
      direction: 'rtl',
    });
    // Only "before" alpha is accepted. In RTL, alpha's visual right edge is its logical start
    // ("before"); its left edge is its logical end ("after"), which is rejected, so "on" wins.
    const onlyBefore = (target: { dropPosition?: string }) =>
      target.dropPosition === 'on' || target.dropPosition === 'before';
    expect(rtl.getDropTargetFromPoint(198, 10, onlyBefore)).toMatchObject({
      key: 'alpha',
      dropPosition: 'before',
    });
    expect(rtl.getDropTargetFromPoint(102, 10, onlyBefore)).toMatchObject({
      key: 'alpha',
      dropPosition: 'on',
    });
  });

  it('drops next to the nearest item when the point is in a gap', () => {
    const collection = new TestCollection([
      { key: 'alpha', type: 'item' },
      { key: 'bravo', type: 'item' },
      { key: 'charlie', type: 'item' },
    ]);
    const ref = createRef<HTMLDivElement>();
    const { container } = render(<CollectionDOM elementRef={ref} />);
    const [alpha, bravo, charlie] = [...container.querySelectorAll<HTMLElement>('[data-key]')];
    // Vertical stack with 20px gaps between 50px tall items.
    alpha!.getBoundingClientRect = () => ({ ...rect(0, 0), top: 0, bottom: 50 }) as DOMRect;
    bravo!.getBoundingClientRect = () => ({ ...rect(0, 0), top: 70, bottom: 120 }) as DOMRect;
    charlie!.getBoundingClientRect = () => ({ ...rect(0, 0), top: 140, bottom: 190 }) as DOMRect;
    const delegate = new ListDropTargetDelegate(collection, ref);
    expect(delegate.getDropTargetFromPoint(10, 60, validTarget)).toMatchObject({
      key: 'bravo',
      dropPosition: 'before',
    });
    expect(delegate.getDropTargetFromPoint(10, 130, validTarget)).toMatchObject({
      key: 'charlie',
      dropPosition: 'before',
    });
    expect(delegate.getDropTargetFromPoint(10, 300, validTarget)).toMatchObject({
      key: 'charlie',
      dropPosition: 'after',
    });
  });
});
