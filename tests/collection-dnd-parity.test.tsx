import { act, fireEvent, render, screen } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'preact/hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  useDrag,
  useDraggableCollection,
  useDraggableItem,
  useDropIndicator,
  useDroppableCollection,
  useDroppableItem,
  type CollectionKey,
  type DraggableCollectionEndEvent,
  type DraggableCollectionState,
  type DropTarget,
  type DroppableCollectionOptions,
  type DroppableCollectionState,
} from '../src';
import { cancelKeyboardDrag } from '../src/dnd/keyboardManager';
import { destroyAnnouncer } from '../src/dnd/liveAnnouncer';
import { MockDataTransfer, asDataTransfer, describedBy } from './dnd-helpers';

const ITEMS = [
  { key: 'a', text: 'Alpha' },
  { key: 'b', text: 'Beta' },
  { key: 'c', text: 'Gamma' },
];

type ListOptions = Partial<
  Pick<
    DroppableCollectionOptions,
    | 'acceptedDragTypes'
    | 'onDrop'
    | 'onDropEnter'
    | 'onInsert'
    | 'onItemDrop'
    | 'onMove'
    | 'onReorder'
    | 'onRootDrop'
    | 'shouldAcceptItemDrop'
    | 'dropTargetDelegate'
  >
>;

interface ListProps extends ListOptions {
  hasAction?: boolean;
  hasDragButton?: boolean;
  selectedKeys?: CollectionKey[];
  withText?: boolean;
  onDragEnd?: (event: DraggableCollectionEndEvent) => void;
  onTargetChange?: (target: DropTarget | null) => void;
}

function sameTarget(left: DropTarget | null, right: DropTarget | null) {
  return (
    left?.type === right?.type &&
    left?.key === right?.key &&
    left?.dropPosition === right?.dropPosition
  );
}

function Indicator({ state, target }: { state: DroppableCollectionState; target: DropTarget }) {
  const ref = useRef<HTMLDivElement>(null);
  const { dropIndicatorProps, isDropTarget } = useDropIndicator({ target }, state, ref);
  return <div {...dropIndicatorProps} data-drop-target={isDropTarget || undefined} ref={ref} />;
}

function Item({
  item,
  dragState,
  dropState,
  hasAction,
  hasDragButton,
}: {
  item: (typeof ITEMS)[number];
  dragState: DraggableCollectionState;
  dropState: DroppableCollectionState;
  hasAction?: boolean;
  hasDragButton?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const target: DropTarget = { type: 'item', key: item.key, dropPosition: 'on' };
  const drop = useDroppableItem({ target }, dropState, ref);
  const drag = useDraggableItem({ key: item.key, hasAction, hasDragButton }, dragState);
  return (
    <div
      {...drop.dropProps}
      {...drag.dragProps}
      aria-label={item.text}
      data-drop-target={drop.isDropTarget || undefined}
      data-key={item.key}
      ref={ref}
      role="listitem"
    >
      {item.text}
      {hasDragButton ? <button {...drag.dragButtonProps} /> : null}
    </div>
  );
}

function List(props: ListProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState<DropTarget | null>(null);
  const keys = ITEMS.map((item) => item.key);
  const text = (key: CollectionKey) => ITEMS.find((item) => item.key === key)?.text ?? '';
  const propsRef = useRef(props);
  propsRef.current = props;

  const dropStateRef = useRef<DroppableCollectionState | undefined>(undefined);
  if (!dropStateRef.current) {
    dropStateRef.current = {
      collection: ITEMS,
      target: null,
      setTarget(next) {
        setTarget(next);
        propsRef.current.onTargetChange?.(next);
      },
      isDropTarget: (candidate) => sameTarget(dropStateRef.current!.target, candidate),
      getDropOperation: ({ target: candidate, isInternal, allowedOperations }) => {
        if (candidate.type === 'root' && isInternal) return 'cancel';
        return allowedOperations.includes('move') ? 'move' : (allowedOperations[0] ?? 'cancel');
      },
    };
  }
  const dropState = dropStateRef.current;
  dropState.target = target;
  dropState.getTextValue = props.withText === false ? undefined : text;

  const dragStateRef = useRef<DraggableCollectionState | undefined>(undefined);
  if (!dragStateRef.current) {
    dragStateRef.current = {
      collection: ITEMS,
      draggedKey: null,
      draggingKeys: new Set(),
      isDragging: () => false,
      getKeysForDrag: (key) => {
        const selected = propsRef.current.selectedKeys ?? [];
        return new Set(selected.includes(key) ? selected : [key]);
      },
      getItems: (key) => [{ 'text/plain': text(key) }],
      getTextValue: text,
      startDrag() {},
      moveDrag() {},
      endDrag: (event) => propsRef.current.onDragEnd?.(event),
    };
  }
  const dragState = dragStateRef.current;

  useDraggableCollection({}, dragState, ref);
  const { collectionProps } = useDroppableCollection(
    {
      keyboardDelegate: {
        getFirstKey: () => keys[0] ?? null,
        getLastKey: () => keys.at(-1) ?? null,
        getKeyBelow: (key) => keys[keys.indexOf(String(key)) + 1] ?? null,
        getKeyAbove: (key) => keys[keys.indexOf(String(key)) - 1] ?? null,
      },
      dropTargetDelegate: props.dropTargetDelegate ?? {
        getDropTargetFromPoint: () => ({ type: 'root' }),
      },
      ...props,
    },
    dropState,
    ref,
  );

  return (
    <div {...collectionProps} aria-label="List" ref={ref} role="list">
      <Indicator state={dropState} target={{ type: 'root' }} />
      <Indicator state={dropState} target={{ type: 'item', key: 'a', dropPosition: 'before' }} />
      {ITEMS.map((item) => (
        <>
          <Item
            dragState={dragState}
            dropState={dropState}
            hasAction={props.hasAction}
            hasDragButton={props.hasDragButton}
            item={item}
            key={item.key}
          />
          <Indicator
            key={`${item.key}-after`}
            state={dropState}
            target={{ type: 'item', key: item.key, dropPosition: 'after' }}
          />
        </>
      ))}
    </div>
  );
}

function External() {
  const drag = useDrag({ getItems: () => [{ 'text/plain': 'External' }] });
  return (
    <div {...drag.dragProps} role="button">
      External
    </div>
  );
}

function focusedLabel() {
  return document.activeElement?.getAttribute('aria-label');
}

afterEach(() => {
  act(() => {
    cancelKeyboardDrag();
  });
  destroyAnnouncer();
  vi.restoreAllMocks();
});

describe('droppable collections: keyboard', () => {
  it('navigates drop positions with the keyboard delegate and inserts external items', async () => {
    const user = userEvent.setup();
    const onInsert = vi.fn();
    const onTargetChange = vi.fn();
    render(
      <>
        <External />
        <List onInsert={onInsert} onTargetChange={onTargetChange} />
      </>,
    );
    screen.getByText('External').focus();
    await user.keyboard('{Enter}');
    // Targets are visited in document order, nested targets before their collection.
    expect(focusedLabel()).toBe('Drop on');
    expect(onTargetChange).toHaveBeenLastCalledWith({ type: 'root' });
    await user.keyboard('{ArrowDown}');
    expect(focusedLabel()).toBe('Insert before Alpha');
    await user.keyboard('{ArrowDown}');
    expect(focusedLabel()).toBe('Alpha');
    await user.keyboard('{ArrowDown}');
    expect(focusedLabel()).toBe('Insert between Alpha and Beta');
    await user.keyboard('{ArrowDown}');
    expect(focusedLabel()).toBe('Beta');
    await user.keyboard('{ArrowUp}');
    expect(focusedLabel()).toBe('Insert between Alpha and Beta');
    await user.keyboard('{End}');
    expect(focusedLabel()).toBe('Insert after Gamma');
    await user.keyboard('{ArrowDown}');
    // No more keys below: fall back to cycling standalone targets.
    expect(document.activeElement).not.toBeNull();
    await user.keyboard('{Home}');
    expect(focusedLabel()).toBe('Insert before Alpha');
    expect(onTargetChange).toHaveBeenLastCalledWith({
      type: 'item',
      key: 'a',
      dropPosition: 'before',
    });
    await user.keyboard('{ArrowDown}{ArrowDown}');
    await user.keyboard('{Enter}');
    expect(onInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        dropOperation: 'move',
        target: { type: 'item', key: 'a', dropPosition: 'after' },
      }),
    );
    expect(await onInsert.mock.calls[0]![0].items[0].getText('text/plain')).toBe('External');
  });

  it('drops on items and on the collection root', async () => {
    const user = userEvent.setup();
    const onItemDrop = vi.fn();
    const onRootDrop = vi.fn();
    render(
      <>
        <External />
        <List onItemDrop={onItemDrop} onRootDrop={onRootDrop} />
      </>,
    );
    screen.getByText('External').focus();
    await user.keyboard('{Enter}{ArrowDown}{ArrowDown}{Enter}');
    expect(onItemDrop).toHaveBeenCalledWith(
      expect.objectContaining({
        isInternal: false,
        target: { type: 'item', key: 'a', dropPosition: 'on' },
      }),
    );

    screen.getByText('External').focus();
    await user.keyboard('{Enter}');
    expect(focusedLabel()).toBe('Drop on');
    await user.keyboard('{Enter}');
    expect(onRootDrop).toHaveBeenCalledTimes(1);

    screen.getByText('External').focus();
    await user.keyboard('{Enter}');
    // Shift+Tab from the first target returns to the source, then wraps to the collection itself.
    await user.tab({ shift: true });
    expect(screen.getByText('External')).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('list')).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onRootDrop).toHaveBeenCalledTimes(2);
    expect(onRootDrop).toHaveBeenLastCalledWith(expect.objectContaining({ dropOperation: 'move' }));
  });

  it('reorders internal drags, or moves them when onMove is provided', async () => {
    const user = userEvent.setup();
    const onReorder = vi.fn();
    const onDragEnd = vi.fn();
    const view = render(<List onDragEnd={onDragEnd} onReorder={onReorder} />);
    screen.getByRole('listitem', { name: 'Alpha' }).focus();
    await user.keyboard('{Enter}');
    // The collection contains the source, but rejects internal root drops here, so navigation
    // starts at the first item position instead.
    expect(focusedLabel()).toBe('Insert before Alpha');
    await user.keyboard('{End}{Enter}');
    expect(onReorder).toHaveBeenCalledWith(
      expect.objectContaining({
        keys: new Set(['a']),
        target: { type: 'item', key: 'c', dropPosition: 'after' },
      }),
    );
    expect(onDragEnd).toHaveBeenCalledWith(
      expect.objectContaining({ dropOperation: 'move', isInternal: true }),
    );

    const onMove = vi.fn();
    view.rerender(<List onMove={onMove} onReorder={onReorder} />);
    screen.getByRole('listitem', { name: 'Beta' }).focus();
    await user.keyboard('{Enter}{Home}{Enter}');
    expect(onMove).toHaveBeenCalledWith(
      expect.objectContaining({
        keys: new Set(['b']),
        target: expect.objectContaining({ key: 'a' }),
      }),
    );
    expect(onReorder).toHaveBeenCalledTimes(1);
  });

  it('reports isInternal false for cancelled drags', async () => {
    const user = userEvent.setup();
    const onDragEnd = vi.fn();
    render(<List onDragEnd={onDragEnd} />);
    screen.getByRole('listitem', { name: 'Alpha' }).focus();
    await user.keyboard('{Enter}{Escape}');
    expect(onDragEnd).toHaveBeenCalledWith(
      expect.objectContaining({ dropOperation: 'cancel', isInternal: false }),
    );
  });

  it('skips item drops rejected by shouldAcceptItemDrop and all targets of unaccepted types', async () => {
    const user = userEvent.setup();
    const view = render(
      <>
        <External />
        <List shouldAcceptItemDrop={(target) => target.key !== 'a'} />
      </>,
    );
    screen.getByText('External').focus();
    await user.keyboard('{Enter}{ArrowDown}{ArrowDown}');
    expect(focusedLabel()).toBe('Insert between Alpha and Beta');
    await user.keyboard('{Escape}');

    view.rerender(
      <>
        <External />
        <List acceptedDragTypes={['application/x-other']} />
      </>,
    );
    const onDragEnd = vi.fn();
    screen.getByText('External').focus();
    await user.keyboard('{Enter}');
    expect(screen.getByText('External')).toHaveFocus();
    expect(onDragEnd).not.toHaveBeenCalled();
  });
});

describe('drop indicators', () => {
  it('labels positions from item text and exposes indicators only during drags', async () => {
    const user = userEvent.setup();
    render(
      <>
        <External />
        <List />
      </>,
    );
    const indicators = document.querySelectorAll('[aria-roledescription="drop indicator"]');
    expect([...indicators].map((indicator) => indicator.getAttribute('aria-label'))).toEqual([
      'Drop on',
      'Insert before Alpha',
      'Insert between Alpha and Beta',
      'Insert between Beta and Gamma',
      'Insert after Gamma',
    ]);
    const root = indicators[0]!;
    expect(root.getAttribute('aria-labelledby')).toBe(`${root.id} ${screen.getByRole('list').id}`);
    for (const indicator of indicators) expect(indicator).toHaveAttribute('aria-hidden', 'true');

    screen.getByText('External').focus();
    await user.keyboard('{Enter}');
    await act(async () => {});
    expect(indicators[1]).not.toHaveAttribute('aria-hidden');
    expect(indicators[0]).toHaveAttribute('data-drop-target', 'true');
    expect(indicators[1]).not.toHaveAttribute('data-drop-target');
    await user.keyboard('{Escape}');
    await act(async () => {});
    expect(indicators[1]).toHaveAttribute('aria-hidden', 'true');
  });

  it('falls back to key-based labels without item text', () => {
    render(<List withText={false} />);
    const labels = [...document.querySelectorAll('[aria-roledescription="drop indicator"]')].map(
      (indicator) => indicator.getAttribute('aria-label'),
    );
    expect(labels).toEqual([
      'Drop on collection',
      'Drop before a',
      'Drop after a',
      'Drop after b',
      'Drop after c',
    ]);
  });
});

describe('draggable collection items', () => {
  it('describes how to start dragging, including Alt + Enter for items with actions', async () => {
    const user = userEvent.setup();
    const view = render(<List />);
    await user.tab();
    const alpha = screen.getByRole('listitem', { name: 'Alpha' });
    expect(describedBy(alpha)).toBe('Press Enter to start dragging.');
    view.rerender(<List hasAction />);
    expect(describedBy(alpha)).toBe('Press Alt + Enter to start dragging.');
    view.rerender(<List selectedKeys={['a', 'b']} />);
    expect(describedBy(alpha)).toBe('Press Enter to drag 2 selected items.');
    view.rerender(<List hasAction selectedKeys={['a', 'b']} />);
    expect(describedBy(alpha)).toBe('Press Alt + Enter to drag 2 selected items.');
  });

  it('only starts dragging items with actions from Alt + Enter', async () => {
    const user = userEvent.setup();
    const onDragEnd = vi.fn();
    render(<List hasAction onDragEnd={onDragEnd} />);
    const alpha = screen.getByRole('listitem', { name: 'Alpha' });
    alpha.focus();
    await user.keyboard('{Enter}');
    expect(alpha).toHaveFocus();
    // A screen reader click performs the action instead of dragging.
    fireEvent.click(alpha, { detail: 0 });
    await user.keyboard('{Alt>}{Enter}{/Alt}');
    expect(focusedLabel()).toBe('Insert before Alpha');
  });

  it('labels drag buttons with the item text or the selection count', () => {
    const view = render(<List hasDragButton />);
    expect(screen.getByRole('button', { name: 'Drag Alpha' })).toBeInTheDocument();
    view.rerender(<List hasDragButton selectedKeys={['a', 'c']} />);
    expect(screen.getAllByRole('button', { name: 'Drag 2 selected items' })).toHaveLength(2);
  });
});

describe('droppable collections: pointer', () => {
  it('tracks the delegate target while dragging over and dispatches to it on drop', () => {
    const onInsert = vi.fn();
    const onTargetChange = vi.fn();
    const onDropEnter = vi.fn();
    render(
      <List
        dropTargetDelegate={{
          getDropTargetFromPoint: (_x, y, isValid) => {
            const target: DropTarget =
              y < 10
                ? { type: 'item', key: 'a', dropPosition: 'before' }
                : { type: 'item', key: 'b', dropPosition: 'after' };
            return isValid(target) ? target : { type: 'root' };
          },
        }}
        onDropEnter={onDropEnter}
        onInsert={onInsert}
        onTargetChange={onTargetChange}
      />,
    );
    const list = screen.getByRole('list');
    const transfer = new MockDataTransfer();
    transfer.setData('text/plain', 'From outside');
    transfer.effectAllowed = 'copyMove';
    const dataTransfer = asDataTransfer(transfer);

    fireEvent.dragEnter(list, { clientX: 1, clientY: 5, dataTransfer });
    expect(onTargetChange).toHaveBeenLastCalledWith({
      type: 'item',
      key: 'a',
      dropPosition: 'before',
    });
    expect(onDropEnter).toHaveBeenCalledWith(
      expect.objectContaining({ target: { type: 'item', key: 'a', dropPosition: 'before' } }),
    );
    fireEvent.dragOver(list, { clientX: 1, clientY: 30, dataTransfer });
    expect(onTargetChange).toHaveBeenLastCalledWith({
      type: 'item',
      key: 'b',
      dropPosition: 'after',
    });
    fireEvent.drop(list, { clientX: 1, clientY: 30, dataTransfer });
    expect(onInsert).toHaveBeenCalledWith(
      expect.objectContaining({ target: { type: 'item', key: 'b', dropPosition: 'after' } }),
    );
    expect(onTargetChange).toHaveBeenLastCalledWith(null);
  });

  it('routes drops on an item element to that item', () => {
    const onItemDrop = vi.fn();
    const onDrop = vi.fn();
    const view = render(<List onItemDrop={onItemDrop} />);
    const beta = screen.getByRole('listitem', { name: 'Beta' });
    const dataTransfer = asDataTransfer(new MockDataTransfer());
    fireEvent.dragEnter(beta, { dataTransfer });
    expect(beta).toHaveAttribute('data-drop-target', 'true');
    fireEvent.drop(beta, { dataTransfer });
    expect(onItemDrop).toHaveBeenCalledWith(
      expect.objectContaining({ target: { type: 'item', key: 'b', dropPosition: 'on' } }),
    );

    // onDrop takes precedence over the specific handlers.
    view.rerender(<List onDrop={onDrop} onItemDrop={onItemDrop} />);
    fireEvent.dragEnter(beta, { dataTransfer });
    fireEvent.drop(beta, { dataTransfer });
    expect(onDrop).toHaveBeenCalledWith(
      expect.objectContaining({ target: { type: 'item', key: 'b', dropPosition: 'on' } }),
    );
    expect(onItemDrop).toHaveBeenCalledTimes(1);
  });
});
