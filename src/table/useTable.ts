/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type {
  JSX,
  RefObject,
  TargetedKeyboardEvent,
  TargetedMouseEvent,
  TargetedPointerEvent,
} from '../preactTypes';
import { useId, useRef, useState } from 'preact/hooks';
import { useCheckbox } from '../hooks/useCheckbox';
import { usePress } from '../interactions/usePress';
import { useLocale } from '../i18n/I18nProvider';
import { useLocalizedStringFormatter } from '../i18n/localizedStrings';
import type { SelectionMode } from '../collections/useListBox';
import { tableStrings } from './strings';

export type SortDirection = 'ascending' | 'descending';
export type TableFocusMode = 'row' | 'cell';
export type TableSelectionBehavior = 'toggle' | 'replace';
export type TablePointerType = 'mouse' | 'pen' | 'touch' | 'keyboard' | 'virtual';

/** Describes the interaction that requested a selection change. */
export interface TableSelectionEvent {
  pointerType: TablePointerType;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  /**
   * True when keyboard focus moved to the row. Only Shift (range) and the `replace` selection
   * behavior select on focus moves.
   */
  isFocusChange?: boolean;
}

export const TABLE_STRINGS_PACKAGE = 'preact-a11y/table';

export interface AriaTableProps {
  focusedCellId?: string;
  selectionMode?: SelectionMode;
  /** How pointer and keyboard selection behave. @default 'toggle' */
  selectionBehavior?: TableSelectionBehavior;
  /**
   * Whether keyboard focus starts on (and arrow keys move between) rows or cells.
   * @default 'cell'
   */
  focusMode?: TableFocusMode;
  /** Whether Escape clears the selection. @default 'clearSelection' */
  escapeKeyBehavior?: 'clearSelection' | 'none';
  rowCount?: number;
  columnCount?: number;
  isDisabled?: boolean;
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  onFocusedCellChange?: (id: string) => void;
  onSelectionAction?: (rowKey: string, event?: TableSelectionEvent) => void;
  onSelectAll?: () => void;
  onClearSelection?: () => void;
  onRowAction?: (rowKey: string) => void;
  onCellAction?: (rowKey: string, columnKey: string) => void;
  onSort?: (columnKey: string) => void;
}

const TYPEAHEAD_TIMEOUT = 1000;

interface GridRow {
  row: HTMLElement;
  cells: HTMLElement[];
}

interface GridModel {
  header: HTMLElement[];
  rows: GridRow[];
}

type Position =
  | { kind: 'header'; column: number }
  | { kind: 'row'; row: number }
  | { kind: 'cell'; row: number; column: number };

function ownedBy(table: HTMLElement, element: Element) {
  return element.closest('[role="grid"], [role="treegrid"]') === table;
}

function byColumn(a: HTMLElement, b: HTMLElement) {
  return Number(a.dataset.columnIndex ?? 0) - Number(b.dataset.columnIndex ?? 0);
}

function isDisabledRow(row: Element | null | undefined) {
  return row?.getAttribute('aria-disabled') === 'true';
}

function buildModel(table: HTMLElement): GridModel {
  const cells = Array.from(table.querySelectorAll<HTMLElement>('[data-table-cell]')).filter(
    (cell) => ownedBy(table, cell),
  );
  const header = cells
    .filter((cell) => cell.getAttribute('role') === 'columnheader')
    .sort(byColumn);
  const rowElements = Array.from(table.querySelectorAll<HTMLElement>('[data-table-row]')).filter(
    (row) => ownedBy(table, row) && !isDisabledRow(row),
  );
  const rows = rowElements.map((row) => ({
    row,
    cells: cells
      .filter(
        (cell) =>
          cell.getAttribute('role') !== 'columnheader' && cell.closest('[role="row"]') === row,
      )
      .sort(byColumn),
  }));
  // Hook consumers that do not mark rows still get cell navigation, grouped by row index.
  if (!rows.length) {
    const groups = new Map<string, HTMLElement[]>();
    for (const cell of cells) {
      if (cell.getAttribute('role') === 'columnheader') continue;
      const row = cell.closest('[role="row"]');
      if (isDisabledRow(row)) continue;
      const key = cell.dataset.rowIndex ?? '';
      groups.set(key, [...(groups.get(key) ?? []), cell]);
    }
    for (const [, group] of [...groups].sort(([a], [b]) => Number(a) - Number(b)))
      rows.push({
        row: group[0]!.closest<HTMLElement>('[role="row"]') ?? group[0]!,
        cells: group.sort(byColumn),
      });
  }
  return { header, rows };
}

function locate(model: GridModel, element: HTMLElement | undefined): Position | null {
  if (!element) return null;
  const header = model.header.indexOf(element);
  if (header >= 0) return { kind: 'header', column: header };
  for (let row = 0; row < model.rows.length; row++) {
    const entry = model.rows[row]!;
    if (entry.row === element) return { kind: 'row', row };
    const column = entry.cells.indexOf(element);
    if (column >= 0) return { kind: 'cell', row, column };
  }
  return null;
}

function findFocusable(model: GridModel, id: string | undefined) {
  if (!id) return undefined;
  return (
    model.header.find((cell) => cell.id === id) ??
    model.rows.flatMap(({ row, cells }) => [row, ...cells]).find((element) => element.id === id)
  );
}

function scrollContainer(table: HTMLElement) {
  let node: HTMLElement | null = table;
  while (node) {
    const overflow = node.ownerDocument.defaultView?.getComputedStyle(node).overflowY;
    if (overflow === 'auto' || overflow === 'scroll') return node;
    node = node.parentElement;
  }
  return table;
}

function isTextInput(element: Element | null) {
  if (!element) return false;
  if (element instanceof HTMLTextAreaElement) return true;
  if (element instanceof HTMLInputElement)
    return ![
      'checkbox',
      'radio',
      'button',
      'submit',
      'reset',
      'range',
      'color',
      'file',
      'image',
    ].includes(element.type);
  return element instanceof HTMLElement && element.isContentEditable;
}

function rowKeyOf(element: HTMLElement | undefined) {
  if (!element) return undefined;
  return (
    element.dataset.rowKey ??
    element.closest<HTMLElement>('[role="row"]')?.dataset.rowKey ??
    undefined
  );
}
const interactiveSelector =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([data-table-cell]):not([data-table-row])';

export function useTable(props: AriaTableProps, ref: RefObject<HTMLElement>) {
  const focusMode = props.focusMode ?? 'cell';
  const { direction, locale } = useLocale();
  const pointerFocus = useRef(false);
  const search = useRef({
    text: '',
    timeout: undefined as ReturnType<typeof setTimeout> | undefined,
  });

  function focusElement(element: HTMLElement | undefined) {
    if (!element?.id) return false;
    props.onFocusedCellChange?.(element.id);
    element.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    return true;
  }

  function firstTarget(model: GridModel) {
    const first = model.rows[0];
    if (first) return focusMode === 'row' ? first.row : (first.cells[0] ?? first.row);
    return model.header[0];
  }

  function pageTarget(model: GridModel, position: Position, down: boolean) {
    if (position.kind === 'header') return undefined;
    const rows = model.rows;
    const startRow = rows[position.row]!.row;
    const container = scrollContainer(ref.current!);
    const pageHeight = container.clientHeight;
    let index = position.row;
    if (pageHeight > 0) {
      const startRect = startRow.getBoundingClientRect();
      if (down) {
        const limit = startRect.top + pageHeight;
        while (
          index + 1 < rows.length &&
          rows[index + 1]!.row.getBoundingClientRect().bottom <= limit
        )
          index++;
        if (index === position.row && index + 1 < rows.length) index++;
      } else {
        const limit = startRect.bottom - pageHeight;
        while (index - 1 >= 0 && rows[index - 1]!.row.getBoundingClientRect().top >= limit) index--;
        if (index === position.row && index > 0) index--;
      }
    } else index = down ? rows.length - 1 : 0;
    const row = rows[index]!;
    return position.kind === 'row'
      ? row.row
      : row.cells[Math.min(position.column, row.cells.length - 1)];
  }

  function navigationTarget(
    model: GridModel,
    position: Position,
    event: TargetedKeyboardEvent<HTMLElement>,
  ): HTMLElement | undefined | null {
    const rtl = direction === 'rtl';
    const key = event.key;
    const forwardKey = rtl ? 'ArrowLeft' : 'ArrowRight';
    const rows = model.rows;
    const ctrl = event.ctrlKey || event.metaKey;
    switch (key) {
      case 'ArrowDown':
        if (position.kind === 'header') {
          const row = rows[0];
          return row?.cells[Math.min(position.column, row.cells.length - 1)];
        }
        if (position.kind === 'row') return rows[position.row + 1]?.row;
        {
          const row = rows[position.row + 1];
          return row?.cells[Math.min(position.column, row.cells.length - 1)];
        }
      case 'ArrowUp':
        if (position.kind === 'header') return null;
        if (position.row === 0) return model.header[position.kind === 'cell' ? position.column : 0];
        if (position.kind === 'row') return rows[position.row - 1]?.row;
        {
          const row = rows[position.row - 1]!;
          return row.cells[Math.min(position.column, row.cells.length - 1)];
        }
      case 'ArrowLeft':
      case 'ArrowRight': {
        const forward = key === forwardKey;
        if (position.kind === 'header') {
          const count = model.header.length;
          return model.header[(position.column + (forward ? 1 : -1) + count) % count];
        }
        const row = rows[position.row]!;
        // Visual right is the first cell in LTR and the last cell in RTL.
        if (position.kind === 'row')
          return (key === 'ArrowRight') !== rtl ? row.cells[0] : row.cells.at(-1);
        const next = row.cells[position.column + (forward ? 1 : -1)];
        if (next) return next;
        return focusMode === 'row' ? row.row : row.cells[position.column];
      }
      case 'Home':
      case 'End': {
        const first = key === 'Home';
        if (position.kind === 'header') return first ? model.header[0] : model.header.at(-1);
        if (ctrl || position.kind === 'row') {
          const row = first ? rows[0] : rows.at(-1);
          if (!row) return null;
          if (position.kind === 'row' && focusMode === 'row') return row.row;
          return first ? row.cells[0] : row.cells.at(-1);
        }
        const row = rows[position.row]!;
        return first ? row.cells[0] : row.cells.at(-1);
      }
      case 'PageDown':
      case 'PageUp':
        return pageTarget(model, position, key === 'PageDown');
      default:
        return null;
    }
  }

  function typeahead(model: GridModel, current: HTMLElement | undefined, character: string) {
    const state = search.current;
    clearTimeout(state.timeout);
    state.text += character;
    state.timeout = setTimeout(() => (state.text = ''), TYPEAHEAD_TIMEOUT);
    const collator = new Intl.Collator(locale, { usage: 'search', sensitivity: 'base' });
    const position = locate(model, current);
    const start = position && position.kind !== 'header' ? position.row : 0;
    const rows = [...model.rows.slice(start), ...model.rows.slice(0, start)];
    for (const entry of rows) {
      const text = entry.row.dataset.textValue;
      const rowHeader = entry.cells.find((cell) => cell.getAttribute('role') === 'rowheader');
      const candidate = text ?? rowHeader?.textContent?.trim() ?? '';
      if (collator.compare(candidate.slice(0, state.text.length), state.text) === 0) {
        if (focusMode === 'row' && (!position || position.kind !== 'cell')) return entry.row;
        return rowHeader ?? entry.cells[0] ?? entry.row;
      }
    }
    return undefined;
  }

  function onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
    if (props.isDisabled || !ref.current) return;
    const table = ref.current;
    const fromTable = event.target === event.currentTarget;
    if (event.key === 'Escape' && !fromTable) {
      // Leave a nested control (entered with F2) and return to grid navigation.
      event.preventDefault();
      table.focus();
      return;
    }
    if (!fromTable) return;
    const model = buildModel(table);
    let current = findFocusable(model, props.focusedCellId);
    const selectionMode = props.selectionMode ?? 'none';
    const ctrl = event.ctrlKey || event.metaKey;

    if (!current) {
      // Focus was never set or the focused row/cell no longer exists.
      if (/^(Arrow|Home|End|Page)/.test(event.key)) {
        event.preventDefault();
        focusElement(firstTarget(model));
      }
      return;
    }

    if (event.key === 'F2') {
      const interactive = current.querySelector<HTMLElement>(interactiveSelector);
      if (interactive) {
        event.preventDefault();
        interactive.focus();
      }
      return;
    }

    if (ctrl && !event.altKey && event.key.toLowerCase() === 'a') {
      if (selectionMode === 'multiple') {
        event.preventDefault();
        props.onSelectAll?.();
      }
      return;
    }

    if (event.key === 'Escape') {
      if (
        (props.escapeKeyBehavior ?? 'clearSelection') === 'clearSelection' &&
        props.onClearSelection
      ) {
        event.preventDefault();
        props.onClearSelection();
      }
      return;
    }

    const position = locate(model, current);
    if (position && /^(Arrow|Home|End|Page)/.test(event.key)) {
      const target = navigationTarget(model, position, event);
      event.preventDefault();
      if (!target || target === current) return;
      focusElement(target);
      const rowKey = target.getAttribute('role') === 'columnheader' ? undefined : rowKeyOf(target);
      if (rowKey && selectionMode !== 'none') {
        const extend = event.shiftKey && selectionMode === 'multiple';
        if (extend || (props.selectionBehavior === 'replace' && !ctrl))
          props.onSelectionAction?.(rowKey, {
            pointerType: 'keyboard',
            shiftKey: extend,
            ctrlKey: event.ctrlKey,
            metaKey: event.metaKey,
            isFocusChange: true,
          });
      }
      return;
    }

    const isHeader = current.getAttribute('role') === 'columnheader';
    if (event.key === 'Enter' || event.key === ' ') {
      if (isHeader) {
        event.preventDefault();
        const control = current.querySelector<HTMLInputElement>(
          'input[type="checkbox"]:not([disabled])',
        );
        if (control && !current.hasAttribute('aria-sort')) control.click();
        else if (current.hasAttribute('aria-sort') && current.dataset.columnKey)
          props.onSort?.(current.dataset.columnKey);
        return;
      }
      const rowKey = rowKeyOf(current);
      if (!rowKey) return;
      event.preventDefault();
      const columnKey = current.dataset.columnKey;
      const hasAction = Boolean(props.onCellAction || props.onRowAction);
      if (event.key === ' ' || !hasAction) {
        if (selectionMode !== 'none')
          props.onSelectionAction?.(rowKey, {
            pointerType: 'keyboard',
            shiftKey: event.shiftKey,
            ctrlKey: event.ctrlKey,
            metaKey: event.metaKey,
          });
        else if (event.key === 'Enter') props.onRowAction?.(rowKey);
      } else if (columnKey && props.onCellAction && current.dataset.tableCell != null)
        props.onCellAction(rowKey, columnKey);
      else props.onRowAction?.(rowKey);
      return;
    }

    if (event.key.length === 1 && !ctrl && !event.altKey) {
      const match = typeahead(model, current, event.key);
      if (match) {
        event.preventDefault();
        focusElement(match);
      }
    }
  }

  return {
    gridProps: {
      id: props.id,
      role: 'grid' as const,
      tabIndex: props.isDisabled ? undefined : 0,
      'aria-activedescendant': props.isDisabled ? undefined : props.focusedCellId,
      'aria-disabled': props.isDisabled || undefined,
      'aria-label': props['aria-label'],
      'aria-labelledby': props['aria-labelledby'],
      'aria-describedby': props['aria-describedby'],
      'aria-multiselectable': props.selectionMode === 'multiple' || undefined,
      'aria-rowcount': props.rowCount,
      'aria-colcount': props.columnCount,
      onKeyDown,
      onPointerDown(event: TargetedPointerEvent<HTMLElement>) {
        if (props.isDisabled || !(event.target instanceof Element)) return;
        if (isTextInput(event.target)) return;
        const target = event.target.closest<HTMLElement>('[data-table-cell], [data-table-row]');
        if (!target || !ownedBy(event.currentTarget, target)) return;
        if (isDisabledRow(target.closest('[role="row"]'))) return;
        pointerFocus.current = true;
        focusElement(target);
      },
      onFocus(event) {
        const fromPointer = pointerFocus.current;
        pointerFocus.current = false;
        if (event.target !== event.currentTarget || fromPointer) return;
        const model = buildModel(event.currentTarget);
        if (!findFocusable(model, props.focusedCellId)) focusElement(firstTarget(model));
      },
    } satisfies JSX.HTMLAttributes<HTMLElement>,
  };
}

export function useTableRowGroup() {
  return {
    rowGroupProps: { role: 'rowgroup' as const } satisfies JSX.HTMLAttributes<HTMLElement>,
  };
}

export interface AriaTableHeaderRowProps {
  rowIndex?: number;
}

export function useTableHeaderRow(props: AriaTableHeaderRowProps = {}) {
  return {
    rowProps: {
      role: 'row' as const,
      'aria-rowindex': props.rowIndex ?? 1,
    } satisfies JSX.HTMLAttributes<HTMLElement>,
  };
}

export interface AriaTableColumnHeaderProps {
  id: string;
  columnKey: string;
  /** The 1-based column index (`aria-colindex`). */
  columnIndex: number;
  sortDirection?: SortDirection;
  allowsSorting?: boolean;
  colSpan?: number;
  onSort?: (columnKey: string) => void;
}

export function useTableColumnHeader(props: AriaTableColumnHeaderProps) {
  const formatter = useLocalizedStringFormatter(tableStrings, TABLE_STRINGS_PACKAGE);
  const descriptionId = `${props.id}-sort-description`;
  const press = usePress({
    isDisabled: !props.allowsSorting,
    onPress: () => props.onSort?.(props.columnKey),
  });
  return {
    columnHeaderProps: {
      ...(props.allowsSorting ? press.pressProps : {}),
      id: props.id,
      role: 'columnheader' as const,
      tabIndex: -1,
      'aria-colindex': props.columnIndex,
      'aria-colspan': props.colSpan && props.colSpan > 1 ? props.colSpan : undefined,
      'aria-sort': props.allowsSorting ? (props.sortDirection ?? 'none') : undefined,
      'aria-describedby': props.allowsSorting ? descriptionId : undefined,
      'data-table-cell': true,
      'data-column-key': props.columnKey,
      'data-column-index': props.columnIndex - 1,
      'data-row-index': 0,
    } satisfies JSX.HTMLAttributes<HTMLElement> & Record<`data-${string}`, unknown>,
    /** Props for a hidden element describing the column as sortable. Render it when sorting. */
    sortDescriptionProps: {
      id: descriptionId,
      hidden: true,
      children: formatter.format('sortable'),
    },
    isPressed: press.isPressed,
  };
}

export interface AriaTableRowProps {
  id: string;
  rowKey: string;
  /** The 1-based row index (`aria-rowindex`), counting header rows. */
  rowIndex: number;
  isSelected?: boolean;
  isDisabled?: boolean;
  /** The table's selection mode; controls whether a press selects or performs the action. */
  selectionMode?: SelectionMode;
  selectionBehavior?: TableSelectionBehavior;
  /** Whether any row is selected. In `toggle` mode, a press acts until a selection exists. */
  hasSelection?: boolean;
  /** Text used for typeahead when the row has no row header cell. */
  textValue?: string;
  onSelect?: (key: string, event?: TableSelectionEvent) => void;
  onAction?: (key: string) => void;
}

function pointerTypeOf(event: MouseEvent): TablePointerType {
  const type = (event as PointerEvent).pointerType;
  if (type === 'mouse' || type === 'pen' || type === 'touch') return type;
  return event.detail === 0 ? 'virtual' : 'mouse';
}

export function useTableRow(props: AriaTableRowProps) {
  const selectionMode = props.selectionMode;
  const behavior = props.selectionBehavior ?? 'toggle';
  return {
    rowProps: {
      id: props.id,
      role: 'row' as const,
      'aria-rowindex': props.rowIndex,
      'aria-selected': props.isSelected,
      'aria-disabled': props.isDisabled || undefined,
      'data-table-row': true,
      'data-row-key': props.rowKey,
      'data-text-value': props.textValue,
      onClick(event: TargetedMouseEvent<HTMLElement>) {
        if (
          props.isDisabled ||
          (event.target instanceof Element &&
            event.target.closest('button, a, input, select, textarea, [role="checkbox"]'))
        )
          return;
        const hasAction = Boolean(props.onAction);
        // Without selection, or in toggle mode before anything is selected, a press acts.
        if (
          hasAction &&
          (selectionMode === 'none' || (behavior === 'toggle' && props.hasSelection === false))
        ) {
          props.onAction!(props.rowKey);
          return;
        }
        props.onSelect?.(props.rowKey, {
          pointerType: pointerTypeOf(event),
          shiftKey: event.shiftKey,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
        });
      },
      onDblClick() {
        if (props.isDisabled || !props.onAction) return;
        // Replace-mode tables (and legacy callers without a selection mode) act on double click.
        if (behavior === 'replace' || selectionMode === undefined) props.onAction(props.rowKey);
      },
    } satisfies JSX.HTMLAttributes<HTMLElement> & Record<`data-${string}`, unknown>,
    expandButtonProps: {} satisfies JSX.ButtonHTMLAttributes<HTMLButtonElement>,
    isSelected: props.isSelected ?? false,
    isDisabled: props.isDisabled ?? false,
  };
}

export interface AriaTableCellProps {
  id: string;
  rowKey: string;
  columnKey: string;
  /** The 1-based row index (`aria-rowindex`). */
  rowIndex: number;
  /** The 1-based column index (`aria-colindex`). */
  columnIndex: number;
  isRowHeader?: boolean;
  colSpan?: number;
}

export function useTableCell(props: AriaTableCellProps) {
  return {
    gridCellProps: {
      id: props.id,
      role: props.isRowHeader ? ('rowheader' as const) : ('gridcell' as const),
      'aria-rowindex': props.rowIndex,
      'aria-colindex': props.columnIndex,
      'aria-colspan': props.colSpan && props.colSpan > 1 ? props.colSpan : undefined,
      'data-table-cell': true,
      'data-row-key': props.rowKey,
      'data-column-key': props.columnKey,
      'data-row-index': props.rowIndex - 1,
      'data-column-index': props.columnIndex - 1,
    } satisfies JSX.HTMLAttributes<HTMLElement> & Record<`data-${string}`, unknown>,
    isPressed: false,
  };
}

export interface AriaTableSelectionCheckboxProps {
  isSelected: boolean;
  isDisabled?: boolean;
  label: string;
  onChange: (selected: boolean) => void;
}

export interface TableSelectionCheckboxAria {
  checkboxProps: JSX.InputHTMLAttributes<HTMLInputElement>;
}

export function useTableSelectionCheckbox(
  props: AriaTableSelectionCheckboxProps,
  ref?: RefObject<HTMLInputElement>,
): TableSelectionCheckboxAria {
  const checkbox = useCheckbox(props, ref);
  return {
    checkboxProps: {
      ...checkbox.inputProps,
      'aria-label': props.label,
    } satisfies JSX.InputHTMLAttributes<HTMLInputElement>,
  };
}

export interface AriaTableSelectAllCheckboxProps {
  selectedCount: number;
  rowCount: number;
  isDisabled?: boolean;
  /** The table selection mode. Single selection gets a "Select" label and is disabled. */
  selectionMode?: SelectionMode;
  'aria-label'?: string;
  onChange: (selected: boolean) => void;
}

/** Pass the input `ref` so the DOM `indeterminate` state is kept in sync. */
export function useTableSelectAllCheckbox(
  props: AriaTableSelectAllCheckboxProps,
  ref?: RefObject<HTMLInputElement>,
): TableSelectionCheckboxAria {
  const formatter = useLocalizedStringFormatter(tableStrings, TABLE_STRINGS_PACKAGE);
  const isSelected = props.rowCount > 0 && props.selectedCount >= props.rowCount;
  const checkbox = useCheckbox(
    {
      isSelected,
      isIndeterminate: props.selectedCount > 0 && !isSelected,
      isDisabled:
        props.isDisabled ||
        props.rowCount === 0 ||
        (props.selectionMode != null && props.selectionMode !== 'multiple'),
      onChange: props.onChange,
    },
    ref,
  );
  return {
    checkboxProps: {
      ...checkbox.inputProps,
      'aria-label':
        props['aria-label'] ??
        (props.selectionMode === 'single' ? formatter.format('select') : 'Select all rows'),
    } satisfies JSX.InputHTMLAttributes<HTMLInputElement>,
  };
}

export interface AriaTableColumnResizeProps {
  columnKey: string;
  value: number;
  minValue?: number;
  maxValue?: number;
  /** Keyboard step in pixels. @default 10 */
  step?: number;
  isDisabled?: boolean;
  'aria-label': string;
  /** Element that receives focus when keyboard resizing ends (for example the table). */
  triggerRef?: RefObject<HTMLElement>;
  onResizeStart?: (columnKey: string, width: number) => void;
  onResize?: (columnKey: string, width: number) => void;
  onResizeEnd?: (columnKey: string, width: number) => void;
}

export function useTableColumnResize(props: AriaTableColumnResizeProps) {
  const [isResizing, setResizing] = useState(false);
  const [isMouseResizing, setMouseResizing] = useState(false);
  const { direction } = useLocale();
  const formatter = useLocalizedStringFormatter(tableStrings, TABLE_STRINGS_PACKAGE);
  const id = `preact-a11y-resizer-${useId()}`;
  const resizing = useRef(false);
  const width = useRef(props.value);
  const pointer = useRef<{ id: number; startX: number; startWidth: number } | null>(null);
  const min = Math.floor(props.minValue ?? 40);
  const max = props.maxValue == null ? Number.MAX_SAFE_INTEGER : Math.floor(props.maxValue);
  const step = props.step ?? 10;
  const value = Math.floor(props.value);
  const clamp = (next: number) => Math.min(max, Math.max(min, next));
  if (!resizing.current) width.current = props.value;

  function start() {
    if (resizing.current) return;
    resizing.current = true;
    width.current = props.value;
    setResizing(true);
    props.onResizeStart?.(props.columnKey, props.value);
  }

  function resize(next: number) {
    const clamped = clamp(next);
    if (!resizing.current) start();
    if (clamped === width.current) return;
    width.current = clamped;
    props.onResize?.(props.columnKey, clamped);
  }

  function end(restoreFocus: boolean) {
    if (!resizing.current) return;
    resizing.current = false;
    setResizing(false);
    setMouseResizing(false);
    props.onResizeEnd?.(props.columnKey, width.current);
    if (restoreFocus) props.triggerRef?.current?.focus();
  }

  return {
    inputProps: {
      id,
      type: 'range' as const,
      min,
      max,
      step,
      value,
      disabled: props.isDisabled,
      'aria-label': props['aria-label'],
      'aria-orientation': 'horizontal' as const,
      'aria-valuetext': formatter.format('columnSize', { value }),
      onFocus: () => start(),
      onBlur: () => end(false),
      onKeyDown(event: TargetedKeyboardEvent<HTMLInputElement>) {
        if (props.isDisabled) return;
        const rtl = direction === 'rtl';
        let delta = 0;
        if (event.key === 'ArrowRight') delta = rtl ? -step : step;
        else if (event.key === 'ArrowLeft') delta = rtl ? step : -step;
        else if (event.key === 'ArrowUp') delta = step;
        else if (event.key === 'ArrowDown') delta = -step;
        else if (event.key === 'Home') {
          event.preventDefault();
          resize(min);
          return;
        } else if (event.key === 'End' && props.maxValue != null) {
          event.preventDefault();
          resize(max);
          return;
        } else if (['Enter', 'Escape', ' ', 'Tab'].includes(event.key)) {
          if (event.key !== 'Tab') event.preventDefault();
          end(event.key !== 'Tab');
          return;
        }
        if (!delta) return;
        event.preventDefault();
        event.stopPropagation();
        resize(width.current + delta);
      },
      onInput(event) {
        resize(event.currentTarget.valueAsNumber);
      },
      onChange(event) {
        resize(event.currentTarget.valueAsNumber);
      },
    } satisfies JSX.InputHTMLAttributes<HTMLInputElement>,
    resizerProps: {
      style: { touchAction: 'none' },
      onPointerDown(event: TargetedPointerEvent<HTMLElement>) {
        if (props.isDisabled || event.button !== 0) return;
        if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        event.stopPropagation();
        pointer.current = { id: event.pointerId, startX: event.clientX, startWidth: props.value };
        if (event.pointerType === 'mouse' || !event.pointerType) setMouseResizing(true);
        event.currentTarget.setPointerCapture?.(event.pointerId);
        start();
      },
      onPointerMove(event: TargetedPointerEvent<HTMLElement>) {
        const current = pointer.current;
        if (!current || current.id !== event.pointerId) return;
        let delta = event.clientX - current.startX;
        if (direction === 'rtl') delta = -delta;
        resize(current.startWidth + delta);
      },
      onPointerUp(event: TargetedPointerEvent<HTMLElement>) {
        const current = pointer.current;
        if (!current || current.id !== event.pointerId) return;
        pointer.current = null;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
        end(false);
      },
      onPointerCancel(event: TargetedPointerEvent<HTMLElement>) {
        if (!pointer.current) return;
        pointer.current = null;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
        end(false);
      },
      onClick(event: TargetedMouseEvent<HTMLElement>) {
        // A press on the resizer must not sort the column.
        event.stopPropagation();
      },
    } satisfies JSX.HTMLAttributes<HTMLElement>,
    isResizing,
    isMouseResizing,
  };
}
