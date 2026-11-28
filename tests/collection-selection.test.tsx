import { act, fireEvent, render, renderHook, screen } from '@testing-library/preact';
import { useRef, useState } from 'preact/hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useGridList, useGridListItem, useListBox, useOption, useTagGroup } from '../src';
// TODO: import from '../src' once the selection helpers are exported there.
import {
  getItemInteractionModel,
  isCtrlKeyPressed,
  isNonContiguousSelectionModifier,
  prefixSelectionManager,
  selectItem,
  useCollectionSelection,
  type CollectionSelectionOptions,
} from '../src/collections/selection';

const keys = ['a', 'b', 'c', 'd', 'e'];

const run = (fn: () => void) => act(fn);
const sorted = (set: ReadonlySet<string>) => keys.filter((key) => set.has(key));

function setup(options: Partial<CollectionSelectionOptions> = {}) {
  const onSelectionChange = vi.fn();
  const hook = renderHook(() =>
    useCollectionSelection({
      selectionMode: 'multiple',
      getKeys: () => keys,
      onSelectionChange,
      ...options,
    }),
  );
  const manager = () => hook.result.current;
  return { manager, onSelectionChange };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useCollectionSelection', () => {
  it('toggles, replaces, extends ranges and selects all', () => {
    const { manager, onSelectionChange } = setup({ disabledKeys: ['d'] });
    run(() => manager().toggleSelection('b'));
    expect([...manager().selectedKeys]).toEqual(['b']);
    run(() => manager().extendSelection('e'));
    // Disabled keys are skipped inside a range.
    expect(sorted(manager().selectedKeys)).toEqual(['b', 'c', 'e']);
    run(() => manager().extendSelection('a'));
    expect(sorted(manager().selectedKeys)).toEqual(['a', 'b']);
    run(() => manager().replaceSelection('c'));
    expect([...manager().selectedKeys]).toEqual(['c']);
    run(() => manager().selectAll());
    expect(sorted(manager().selectedKeys)).toEqual(['a', 'b', 'c', 'e']);
    run(() => manager().clearSelection());
    expect(manager().isEmpty).toBe(true);
    expect(onSelectionChange).toHaveBeenCalledTimes(6);
  });

  it('does not report unchanged selections', () => {
    const { manager, onSelectionChange } = setup({ defaultSelectedKeys: ['a'] });
    run(() => manager().replaceSelection('a'));
    run(() => manager().clearSelection());
    run(() => manager().clearSelection());
    expect(onSelectionChange).toHaveBeenCalledTimes(1);
  });

  it('honors disallowEmptySelection', () => {
    const { manager } = setup({ defaultSelectedKeys: ['a'], disallowEmptySelection: true });
    run(() => manager().toggleSelection('a'));
    run(() => manager().clearSelection());
    run(() => manager().replaceSelection('zzz-unknown'));
    expect([...manager().selectedKeys]).toEqual(['a']);
  });

  it('implements single selection semantics', () => {
    const { manager } = setup({ selectionMode: 'single' });
    run(() => manager().toggleSelection('a'));
    run(() => manager().toggleSelection('b'));
    expect([...manager().selectedKeys]).toEqual(['b']);
    run(() => manager().extendSelection('c'));
    expect([...manager().selectedKeys]).toEqual(['c']);
    run(() => manager().selectAll());
    expect([...manager().selectedKeys]).toEqual(['c']);
    run(() => manager().toggleSelection('c'));
    expect(manager().isEmpty).toBe(true);
  });

  it('ignores every change when selection is disabled', () => {
    const { manager, onSelectionChange } = setup({ selectionMode: 'none' });
    run(() => {
      manager().toggleSelection('a');
      manager().replaceSelection('a');
      manager().extendSelection('a');
      manager().selectAll();
    });
    expect(onSelectionChange).not.toHaveBeenCalled();
    expect(manager().canSelectItem('a')).toBe(false);
  });

  it('distinguishes disabled behaviors', () => {
    const all = setup({ disabledKeys: ['a'], isItemDisabled: (key) => key === 'b' });
    expect(all.manager().isDisabled('a')).toBe(true);
    expect(all.manager().isDisabled('b')).toBe(true);
    const selection = setup({ disabledKeys: ['a'], disabledBehavior: 'selection' });
    expect(selection.manager().isDisabled('a')).toBe(false);
    expect(selection.manager().canSelectItem('a')).toBe(false);
  });

  it('keeps controlled selection owned by the consumer', () => {
    const { manager, onSelectionChange } = setup({ selectedKeys: ['a'] });
    run(() => manager().toggleSelection('b'));
    expect(onSelectionChange).toHaveBeenCalledWith(new Set(['a', 'b']));
    expect([...manager().selectedKeys]).toEqual(['a']);
  });

  it('switches to toggle behavior after a long press until the selection empties', () => {
    const { manager } = setup({ selectionBehavior: 'replace' });
    expect(manager().selectionBehavior).toBe('replace');
    run(() => {
      manager().toggleSelection('a');
      manager().setSelectionBehavior('toggle');
    });
    expect(manager().selectionBehavior).toBe('toggle');
    run(() => manager().clearSelection());
    expect(manager().selectionBehavior).toBe('replace');
    run(() => manager().toggleSelection('b'));
    expect(manager().selectionBehavior).toBe('replace');
  });

  it('maps DOM ids through prefixSelectionManager', () => {
    const { manager } = setup();
    const prefixed = () => prefixSelectionManager(manager(), 'list-');
    run(() => prefixed().toggleSelection('list-a'));
    expect(prefixed().isSelected('list-a')).toBe(true);
    expect([...prefixed().selectedKeys]).toEqual(['list-a']);
    run(() => prefixed().extendSelection('list-c'));
    expect(prefixed().selectedKeys.size).toBe(3);
    run(() => prefixed().replaceSelection('list-b'));
    expect(prefixed().isEmpty).toBe(false);
    expect(prefixed().canSelectItem('list-b')).toBe(true);
    expect(prefixed().isDisabled('list-b')).toBe(false);
    expect(prefixed().selectionMode).toBe('multiple');
    expect(prefixed().disallowEmptySelection).toBe(false);
    run(() => prefixed().selectAll());
    expect(prefixed().selectedKeys.size).toBe(5);
    run(() => prefixed().clearSelection());
    run(() => prefixed().setSelectionBehavior('replace'));
    expect(prefixed().selectionBehavior).toBe('replace');
  });
});

describe('selection helpers', () => {
  it('uses Ctrl on other platforms and Cmd/Alt on Apple platforms', () => {
    expect(isCtrlKeyPressed({ ctrlKey: true })).toBe(true);
    expect(isNonContiguousSelectionModifier({ ctrlKey: true })).toBe(true);
    vi.stubGlobal('navigator', { ...navigator, platform: 'MacIntel' });
    expect(isCtrlKeyPressed({ ctrlKey: true })).toBe(false);
    expect(isCtrlKeyPressed({ metaKey: true })).toBe(true);
    expect(isNonContiguousSelectionModifier({ altKey: true })).toBe(true);
  });

  it('derives primary and secondary actions like useSelectableItem', () => {
    const { manager } = setup({ selectionBehavior: 'replace' });
    expect(getItemInteractionModel(manager(), 'a', { hasAction: true })).toMatchObject({
      allowsSelection: true,
      hasPrimaryAction: false,
      hasSecondaryAction: true,
    });
    const toggle = setup();
    expect(getItemInteractionModel(toggle.manager(), 'a', { hasAction: true })).toMatchObject({
      hasPrimaryAction: true,
    });
    run(() => toggle.manager().toggleSelection('a'));
    expect(getItemInteractionModel(toggle.manager(), 'a', { hasAction: true })).toMatchObject({
      hasPrimaryAction: false,
      hasAction: false,
    });
    expect(getItemInteractionModel(undefined, 'a', { hasAction: true })).toMatchObject({
      allowsSelection: false,
      hasPrimaryAction: true,
    });
    expect(
      getItemInteractionModel(manager(), 'a', { hasAction: true, isDisabled: true }),
    ).toMatchObject({ allowsActions: false, hasAction: false });
  });

  it('selects with pointer and keyboard modifiers', () => {
    const { manager } = setup({ selectionBehavior: 'replace' });
    run(() => selectItem(manager(), 'a', { pointerType: 'mouse' }));
    run(() => selectItem(manager(), 'c', { pointerType: 'mouse', ctrlKey: true }));
    expect(sorted(manager().selectedKeys)).toEqual(['a', 'c']);
    run(() => selectItem(manager(), 'b', { pointerType: 'keyboard', ctrlKey: true }));
    expect(manager().selectedKeys.size).toBe(3);
    run(() => selectItem(manager(), 'e', { pointerType: 'touch' }));
    expect(manager().selectedKeys.size).toBe(4);
    run(() => selectItem(manager(), 'd', { pointerType: 'mouse' }));
    expect([...manager().selectedKeys]).toEqual(['d']);
    run(() => selectItem(manager(), 'b', { pointerType: 'mouse', shiftKey: true }));
    expect(sorted(manager().selectedKeys)).toEqual(['b', 'c', 'd']);
  });
});

describe('legacy hook contracts without a selection manager', () => {
  function LegacyListBox(props: { onSelectionAction: (key: string) => void; onClear: () => void }) {
    const ref = useRef<HTMLDivElement>(null);
    const [focusedKey, setFocusedKey] = useState<string>();
    const { listBoxProps } = useListBox(
      {
        'aria-label': 'Legacy',
        focusedKey,
        onFocusedKeyChange: setFocusedKey,
        onSelectionAction: props.onSelectionAction,
        onClearSelection: props.onClear,
      },
      ref,
    );
    return (
      <div {...listBoxProps} ref={ref}>
        <LegacyOption id="one" focusedKey={focusedKey} onAction={props.onSelectionAction} />
        <LegacyOption id="two" focusedKey={focusedKey} onAction={props.onSelectionAction} />
      </div>
    );
  }
  function LegacyOption(props: {
    id: string;
    focusedKey?: string;
    onAction: (key: string) => void;
  }) {
    const { optionProps } = useOption({
      id: props.id,
      key: props.id,
      isFocused: props.focusedKey === props.id,
      onAction: props.onAction,
    });
    return (
      <div {...optionProps} data-key={props.id}>
        {props.id}
      </div>
    );
  }

  it('reports Space, Enter, click and Escape through callbacks', () => {
    const onSelectionAction = vi.fn();
    const onClear = vi.fn();
    render(<LegacyListBox onClear={onClear} onSelectionAction={onSelectionAction} />);
    const listbox = screen.getByRole('listbox');
    act(() => listbox.focus());
    expect(listbox).toHaveAttribute('aria-activedescendant', 'one');
    fireEvent.keyDown(listbox, { key: 'ArrowDown' });
    fireEvent.keyDown(listbox, { key: ' ' });
    expect(onSelectionAction).toHaveBeenLastCalledWith('two');
    fireEvent.keyDown(listbox, { key: 'Escape' });
    expect(onClear).toHaveBeenCalled();
    fireEvent.click(screen.getByText('one'));
    expect(onSelectionAction).toHaveBeenLastCalledWith('one');
    expect(screen.getByText('one')).not.toHaveAttribute('aria-selected');
  });

  function LegacyGrid(props: {
    onSelectionAction: (key: string) => void;
    onAction: (key: string) => void;
  }) {
    const ref = useRef<HTMLDivElement>(null);
    const [focusedKey, setFocusedKey] = useState<string>();
    const { gridProps } = useGridList(
      {
        'aria-label': 'Legacy grid',
        focusedKey,
        onFocusedKeyChange: setFocusedKey,
        onSelectionAction: props.onSelectionAction,
        onAction: props.onAction,
      },
      ref,
    );
    return (
      <div {...gridProps} ref={ref}>
        <LegacyRow id="row-1" onAction={props.onAction} onSelect={props.onSelectionAction} />
      </div>
    );
  }
  function LegacyRow(props: {
    id: string;
    onSelect: (key: string) => void;
    onAction: (key: string) => void;
  }) {
    const { rowProps, gridCellProps } = useGridListItem({
      id: props.id,
      key: props.id,
      isSelected: false,
      onSelect: props.onSelect,
      onAction: props.onAction,
    });
    return (
      <div {...rowProps} data-grid-key={props.id}>
        <div {...gridCellProps}>Row</div>
      </div>
    );
  }

  it('keeps the legacy grid list Space/Enter/click/double click callbacks', () => {
    const onSelectionAction = vi.fn();
    const onAction = vi.fn();
    render(<LegacyGrid onAction={onAction} onSelectionAction={onSelectionAction} />);
    const grid = screen.getByRole('grid');
    act(() => grid.focus());
    fireEvent.keyDown(grid, { key: ' ' });
    expect(onSelectionAction).toHaveBeenCalledWith('row-1');
    fireEvent.keyDown(grid, { key: 'Enter' });
    expect(onAction).toHaveBeenCalledWith('row-1');
    const row = screen.getByRole('row');
    expect(row).toHaveAttribute('aria-selected', 'false');
    fireEvent.click(row);
    expect(onSelectionAction).toHaveBeenCalledTimes(2);
    fireEvent.dblClick(row);
    expect(onAction).toHaveBeenCalledTimes(2);
  });

  function LegacyTags(props: {
    onRemove: (keys: Set<string>) => void;
    onSelectionAction: (key: string) => void;
  }) {
    const ref = useRef<HTMLDivElement>(null);
    const [focusedKey, setFocusedKey] = useState<string>();
    const { gridProps } = useTagGroup(
      {
        'aria-label': 'Legacy tags',
        tagCount: 2,
        focusedKey,
        selectedKeys: new Set(['t1', 't2']),
        onFocusedKeyChange: setFocusedKey,
        onSelectionAction: props.onSelectionAction,
        onRemove: props.onRemove,
      },
      ref,
    );
    return (
      <div {...gridProps} ref={ref}>
        <div aria-label="T1" data-tag-key="t1" id="t1" role="row" />
        <div aria-label="T2" data-tag-key="t2" id="t2" role="row" />
      </div>
    );
  }

  it('removes the legacy selected keys and reports Space', () => {
    const onRemove = vi.fn();
    const onSelectionAction = vi.fn();
    render(<LegacyTags onRemove={onRemove} onSelectionAction={onSelectionAction} />);
    const grid = screen.getByRole('grid');
    act(() => grid.focus());
    fireEvent.keyDown(grid, { key: ' ' });
    expect(onSelectionAction).toHaveBeenCalledWith('t1');
    fireEvent.keyDown(grid, { key: 'Delete' });
    expect(onRemove).toHaveBeenCalledWith(new Set(['t1', 't2']));
  });
});
