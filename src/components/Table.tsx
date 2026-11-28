import { createContext, toChildArray } from 'preact';
import type { ComponentChildren, Ref, VNode } from 'preact';
import type { JSX } from '../preactTypes';
import { useContext, useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import {
  TABLE_STRINGS_PACKAGE,
  useTable,
  useTableCell,
  useTableColumnHeader,
  useTableColumnResize,
  useTableHeaderRow,
  useTableRow,
  useTableRowGroup,
  useTableSelectAllCheckbox,
  useTableSelectionCheckbox,
  type SortDirection,
  type TableFocusMode,
  type TableSelectionBehavior,
  type TableSelectionEvent,
} from '../table/useTable';
import { announceTableMessage } from '../table/announce';
import { tableStrings } from '../table/strings';
import type { SelectionMode } from '../collections/useListBox';
import { useLocalizedStringFormatter } from '../i18n/localizedStrings';
import { mergeRefs } from '../utils/mergeRefs';
import { VisuallyHidden } from '../visually-hidden';
import { px } from '../utils/px';
import { mergeProps } from '../utils/mergeProps';

export interface SortDescriptor {
  column: string;
  direction: SortDirection;
}

interface TableContextValue {
  baseId: string;
  tableRef: { current: HTMLTableElement | null };
  columnIds: string[];
  rowKeys: string[];
  enabledRowKeys: string[];
  selectedKeys: Set<string>;
  selectionMode: SelectionMode;
  selectionBehavior: TableSelectionBehavior;
  hasRowAction: boolean;
  sortDescriptor?: SortDescriptor;
  focusedCellId?: string;
  isDisabled: boolean;
  focusCell(id: string): void;
  select(key: string, event?: TableSelectionEvent): void;
  toggle(key: string): void;
  selectAll(selected: boolean): void;
  action(key: string): void;
  cellAction(rowKey: string, columnKey: string): void;
  sort(columnKey: string): void;
  getWidth(columnKey: string, fallback?: number): number | undefined;
  setWidth(columnKey: string, width: number): void;
  resizeStart(columnKey: string, width: number): void;
  resizeEnd(columnKey: string, width: number): void;
}

interface RowContextValue {
  rowKey: string;
  rowIndex: number;
  isDisabled: boolean;
  label: string;
}

const TableContext = /* @__PURE__ */ createContext<TableContextValue | null>(null);
const RowContext = /* @__PURE__ */ createContext<RowContextValue | null>(null);

function childrenOfType<P>(children: ComponentChildren, type: (props: P) => ComponentChildren) {
  const result: Array<VNode<P>> = [];
  for (const child of toChildArray(children)) {
    if (typeof child === 'object' && child != null && child.type === type)
      result.push(child as VNode<P>);
  }
  return result;
}

function tableParts(children: ComponentChildren) {
  const headers = childrenOfType(children, TableHeader);
  const bodies = childrenOfType(children, TableBody);
  const columns = headers.flatMap((header) => childrenOfType(header.props.children, TableColumn));
  const rows = bodies.flatMap((body) => childrenOfType(body.props.children, TableRow));
  return { columns, rows };
}

function textOf(children: ComponentChildren): string {
  return toChildArray(children)
    .map((child) => (typeof child === 'string' || typeof child === 'number' ? String(child) : ''))
    .join('')
    .trim();
}

export interface TableProps extends Omit<
  JSX.TableHTMLAttributes<HTMLTableElement>,
  'aria-label' | 'aria-labelledby' | 'onChange'
> {
  children: ComponentChildren;
  selectionMode?: SelectionMode;
  /**
   * `toggle` (default) toggles rows on press, like checkboxes. `replace` replaces the selection
   * on press and arrow keys, with Ctrl/Cmd to toggle and Shift to extend.
   */
  selectionBehavior?: TableSelectionBehavior;
  /** Whether keyboard focus starts on rows or cells. @default 'cell' */
  focusMode?: TableFocusMode;
  /** Whether the last selected row can be deselected. */
  disallowEmptySelection?: boolean;
  /** Whether Escape clears the selection. @default 'clearSelection' */
  escapeKeyBehavior?: 'clearSelection' | 'none';
  selectedKeys?: Iterable<string>;
  defaultSelectedKeys?: Iterable<string>;
  /** Keys of rows that cannot be focused, selected, or acted on. */
  disabledKeys?: Iterable<string>;
  sortDescriptor?: SortDescriptor;
  defaultSortDescriptor?: SortDescriptor;
  columnWidths?: ReadonlyMap<string, number>;
  defaultColumnWidths?: ReadonlyMap<string, number>;
  isDisabled?: boolean;
  elementRef?: Ref<HTMLTableElement>;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  onSelectionChange?: (keys: Set<string>) => void;
  onSortChange?: (descriptor: SortDescriptor) => void;
  onColumnWidthsChange?: (widths: Map<string, number>) => void;
  onResizeStart?: (widths: Map<string, number>) => void;
  onResizeEnd?: (widths: Map<string, number>) => void;
  onRowAction?: (key: string) => void;
  onCellAction?: (rowKey: string, columnKey: string) => void;
}

function range(keys: string[], from: string, to: string) {
  const a = keys.indexOf(from);
  const b = keys.indexOf(to);
  if (a < 0 || b < 0) return [to];
  return keys.slice(Math.min(a, b), Math.max(a, b) + 1);
}

export function Table({
  children,
  selectionMode = 'none',
  selectionBehavior = 'toggle',
  focusMode = 'cell',
  disallowEmptySelection = false,
  escapeKeyBehavior = 'clearSelection',
  selectedKeys,
  defaultSelectedKeys,
  disabledKeys,
  sortDescriptor: controlledSort,
  defaultSortDescriptor,
  columnWidths,
  defaultColumnWidths,
  isDisabled = false,
  elementRef,
  onSelectionChange,
  onSortChange,
  onColumnWidthsChange,
  onResizeStart,
  onResizeEnd,
  onRowAction,
  onCellAction,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  'aria-describedby': ariaDescribedby,
  id,
  ...domProps
}: TableProps) {
  const localRef = useRef<HTMLTableElement>(null);
  const baseId = `preact-a11y-table-${useId()}`;
  const formatter = useLocalizedStringFormatter(tableStrings, TABLE_STRINGS_PACKAGE);
  const { columns, rows } = tableParts(children);
  const columnIds = columns.map((column) => column.props.id);
  const defaultWidths = new Map(
    columns.flatMap((column) =>
      column.props.defaultWidth == null ? [] : [[column.props.id, column.props.defaultWidth]],
    ),
  );
  const disabled = new Set(disabledKeys);
  const rowKeys = rows.map((row) => row.props.id);
  const enabledRowKeys = rows
    .filter((row) => !row.props.isDisabled && !disabled.has(row.props.id))
    .map((row) => row.props.id);
  const [uncontrolledSelection, setUncontrolledSelection] = useState(
    () => new Set(defaultSelectedKeys),
  );
  const selection = useMemo(
    () => (selectedKeys === undefined ? uncontrolledSelection : new Set(selectedKeys)),
    [selectedKeys, uncontrolledSelection],
  );
  const anchor = useRef<{ anchor?: string; current?: string }>({});
  const [uncontrolledSort, setUncontrolledSort] = useState(defaultSortDescriptor);
  const sortDescriptor = controlledSort ?? uncontrolledSort;
  const [uncontrolledWidths, setUncontrolledWidths] = useState(() => new Map(defaultColumnWidths));
  const widths = useMemo(
    () => (columnWidths === undefined ? uncontrolledWidths : new Map(columnWidths)),
    [columnWidths, uncontrolledWidths],
  );
  const latestWidths = useRef(widths);
  latestWidths.current = widths;
  const [focusedCellId, setFocusedCellId] = useState<string>();

  function commitSelection(next: Set<string>) {
    if (disallowEmptySelection && next.size === 0 && selection.size > 0) return;
    if (selectedKeys === undefined) setUncontrolledSelection(next);
    onSelectionChange?.(next);
  }

  function replace(key: string) {
    anchor.current = { anchor: key, current: key };
    if (selection.size === 1 && selection.has(key)) return;
    commitSelection(new Set([key]));
  }

  function toggle(key: string) {
    if (selectionMode === 'none' || isDisabled || !enabledRowKeys.includes(key)) return;
    if (selectionMode === 'single') {
      if (selection.has(key)) commitSelection(new Set());
      else replace(key);
      return;
    }
    const next = new Set(selection);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    anchor.current = { anchor: key, current: key };
    commitSelection(next);
  }

  function extend(key: string) {
    const start = anchor.current.anchor ?? key;
    const previous = anchor.current.current ?? start;
    const next = new Set(selection);
    for (const item of range(enabledRowKeys, start, previous)) next.delete(item);
    for (const item of range(enabledRowKeys, start, key)) next.add(item);
    anchor.current = { anchor: start, current: key };
    commitSelection(next);
  }

  function select(key: string, event: TableSelectionEvent = { pointerType: 'virtual' }) {
    if (selectionMode === 'none' || isDisabled || !enabledRowKeys.includes(key)) return;
    const modifier = Boolean(event.ctrlKey || event.metaKey);
    if (event.isFocusChange) {
      if (event.shiftKey && selectionMode === 'multiple') extend(key);
      else if (selectionBehavior === 'replace' && !modifier) replace(key);
      return;
    }
    if (selectionMode === 'single') {
      if (selection.has(key) && !disallowEmptySelection) toggle(key);
      else replace(key);
    } else if (event.shiftKey) extend(key);
    else if (
      selectionBehavior === 'toggle' ||
      modifier ||
      event.pointerType === 'touch' ||
      event.pointerType === 'virtual'
    )
      toggle(key);
    else replace(key);
  }

  function selectAll(selected: boolean) {
    if (selectionMode !== 'multiple' || isDisabled) return;
    commitSelection(selected ? new Set(enabledRowKeys) : new Set<string>());
  }

  function sort(column: string) {
    const next: SortDescriptor = {
      column,
      direction:
        sortDescriptor?.column === column && sortDescriptor.direction === 'ascending'
          ? 'descending'
          : 'ascending',
    };
    if (controlledSort === undefined) setUncontrolledSort(next);
    onSortChange?.(next);
  }

  // Announce sort changes (not the initial sort) for screen reader users.
  const previousSort = useRef(sortDescriptor);
  useEffect(() => {
    const previous = previousSort.current;
    previousSort.current = sortDescriptor;
    if (
      !sortDescriptor ||
      (previous?.column === sortDescriptor.column &&
        previous.direction === sortDescriptor.direction)
    )
      return;
    const column = columns.find((item) => item.props.id === sortDescriptor.column);
    const columnName =
      column?.props.textValue ?? (column ? textOf(column.props.children) : '') ?? '';
    announceTableMessage(
      formatter.format(
        sortDescriptor.direction === 'ascending' ? 'ascendingSort' : 'descendingSort',
        { columnName: columnName || sortDescriptor.column },
      ),
    );
  }, [sortDescriptor?.column, sortDescriptor?.direction]);

  function setWidth(column: string, width: number) {
    const next = new Map(latestWidths.current);
    next.set(column, width);
    latestWidths.current = next;
    if (columnWidths === undefined) setUncontrolledWidths(next);
    onColumnWidthsChange?.(next);
  }

  function widthsWith(column: string, width: number) {
    const next = new Map(latestWidths.current);
    next.set(column, width);
    return next;
  }

  const hasAction = Boolean(onRowAction || onCellAction);
  const context: TableContextValue = {
    baseId,
    tableRef: localRef,
    columnIds,
    rowKeys,
    enabledRowKeys,
    selectedKeys: selection,
    selectionMode,
    selectionBehavior,
    hasRowAction: Boolean(onRowAction),
    sortDescriptor,
    focusedCellId,
    isDisabled,
    focusCell: setFocusedCellId,
    select,
    toggle,
    selectAll,
    action: (key) => onRowAction?.(key),
    cellAction: (rowKey, columnKey) => onCellAction?.(rowKey, columnKey),
    sort,
    getWidth: (column, fallback) => widths.get(column) ?? defaultWidths.get(column) ?? fallback,
    setWidth,
    resizeStart: (column, width) => onResizeStart?.(widthsWith(column, width)),
    resizeEnd: (column, width) => onResizeEnd?.(widthsWith(column, width)),
  };
  const result = useTable(
    {
      id: id as string | undefined,
      focusedCellId,
      selectionMode,
      selectionBehavior,
      focusMode,
      escapeKeyBehavior,
      rowCount: rows.length + 1,
      columnCount: columns.length,
      isDisabled,
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledby,
      'aria-describedby': ariaDescribedby as string | undefined,
      onFocusedCellChange: setFocusedCellId,
      onSelectionAction: select,
      onSelectAll: () => selectAll(true),
      onClearSelection:
        selectionMode === 'none' || selection.size === 0 || disallowEmptySelection
          ? undefined
          : () => commitSelection(new Set()),
      onRowAction: hasAction ? onRowAction : undefined,
      onCellAction,
      onSort: sort,
    },
    localRef,
  );
  return (
    <TableContext.Provider value={context}>
      <table
        {...mergeProps<Record<string, unknown>>(
          domProps as Record<string, unknown>,
          result.gridProps as Record<string, unknown>,
        )}
        data-disabled={isDisabled || undefined}
        ref={mergeRefs(localRef, elementRef)}
      >
        {children}
      </table>
    </TableContext.Provider>
  );
}

function useTableContext(component: string) {
  const context = useContext(TableContext);
  if (!context) throw new Error(`${component} must be rendered inside <Table>.`);
  return context;
}

export interface TableHeaderProps {
  children: ComponentChildren;
  className?: string;
}

export function TableHeader({ children, className }: TableHeaderProps) {
  const group = useTableRowGroup();
  const row = useTableHeaderRow();
  return (
    <thead
      {...(group.rowGroupProps as JSX.HTMLAttributes<HTMLTableSectionElement>)}
      className={className}
    >
      <tr {...(row.rowProps as JSX.HTMLAttributes<HTMLTableRowElement>)}>{children}</tr>
    </thead>
  );
}

export interface TableColumnProps {
  id: string;
  children: ComponentChildren;
  /** Plain-text name used for sort announcements and the resizer label. */
  textValue?: string;
  allowsSorting?: boolean;
  allowsResizing?: boolean;
  defaultWidth?: number;
  minWidth?: number;
  maxWidth?: number;
  className?: string;
  resizerClassName?: string;
}

export function TableColumn({
  id,
  children,
  textValue,
  allowsSorting,
  allowsResizing,
  defaultWidth,
  minWidth,
  maxWidth,
  className,
  resizerClassName,
}: TableColumnProps) {
  const context = useTableContext('TableColumn');
  const columnIndex = context.columnIds.indexOf(id);
  const headerId = `${context.baseId}-header-${id}`;
  const sortDirection =
    context.sortDescriptor?.column === id ? context.sortDescriptor.direction : undefined;
  const result = useTableColumnHeader({
    id: headerId,
    columnKey: id,
    columnIndex: columnIndex + 1,
    allowsSorting,
    sortDirection,
    onSort: context.sort,
  });
  const width = context.getWidth(id, defaultWidth);
  const { children: description, ...descriptionProps } = result.sortDescriptionProps;
  const name = textValue ?? (textOf(children) || id);
  return (
    <th
      {...(result.columnHeaderProps as JSX.ThHTMLAttributes<HTMLTableCellElement>)}
      className={className}
      data-allows-sorting={allowsSorting || undefined}
      data-focused={context.focusedCellId === headerId || undefined}
      data-pressed={result.isPressed || undefined}
      data-sort-direction={sortDirection}
      style={width == null ? undefined : { width: px(width) }}
    >
      {children}
      {allowsSorting && <span {...descriptionProps}>{description}</span>}
      {allowsResizing && (
        <TableColumnResizer
          className={resizerClassName}
          columnId={id}
          label={`Resize ${name} column`}
          maxValue={maxWidth}
          minValue={minWidth}
          value={width ?? 120}
        />
      )}
    </th>
  );
}

export interface TableBodyProps {
  children: ComponentChildren;
  className?: string;
  /** Rendered in a full-width row when the body has no rows. */
  renderEmptyState?: () => ComponentChildren;
}

export function TableBody({ children, className, renderEmptyState }: TableBodyProps) {
  const context = useTableContext('TableBody');
  const result = useTableRowGroup();
  const isEmpty = toChildArray(children).length === 0;
  return (
    <tbody
      {...(result.rowGroupProps as JSX.HTMLAttributes<HTMLTableSectionElement>)}
      className={className}
      data-empty={isEmpty || undefined}
    >
      {isEmpty && renderEmptyState ? (
        <tr aria-rowindex={2} role="row">
          <td
            aria-colspan={context.columnIds.length || undefined}
            colSpan={context.columnIds.length || undefined}
            role="gridcell"
          >
            {renderEmptyState()}
          </td>
        </tr>
      ) : (
        children
      )}
    </tbody>
  );
}

export interface TableRowProps {
  id: string;
  children: ComponentChildren;
  textValue?: string;
  isDisabled?: boolean;
  className?: string;
}

export function TableRow({
  id,
  children,
  textValue,
  isDisabled = false,
  className,
}: TableRowProps) {
  const context = useTableContext('TableRow');
  const rowIndex = context.rowKeys.indexOf(id) + 2;
  const disabled = context.isDisabled || isDisabled || !context.enabledRowKeys.includes(id);
  const rowId = `${context.baseId}-row-${id}`;
  const result = useTableRow({
    id: rowId,
    rowKey: id,
    rowIndex,
    textValue,
    isSelected: context.selectionMode === 'none' ? undefined : context.selectedKeys.has(id),
    isDisabled: disabled,
    selectionMode: context.selectionMode,
    selectionBehavior: context.selectionBehavior,
    hasSelection: context.selectedKeys.size > 0,
    onSelect: context.select,
    onAction: context.hasRowAction ? context.action : undefined,
  });
  return (
    <RowContext.Provider
      value={{ rowKey: id, rowIndex, isDisabled: disabled, label: textValue ?? id }}
    >
      <tr
        {...(result.rowProps as JSX.HTMLAttributes<HTMLTableRowElement>)}
        className={className}
        data-disabled={disabled || undefined}
        data-focused={context.focusedCellId === rowId || undefined}
        data-selected={result.isSelected || undefined}
      >
        {children}
      </tr>
    </RowContext.Provider>
  );
}

export interface TableCellProps {
  columnId: string;
  children: ComponentChildren;
  isRowHeader?: boolean;
  className?: string;
}

export function TableCell({ columnId, children, isRowHeader, className }: TableCellProps) {
  const table = useContext(TableContext);
  const row = useContext(RowContext);
  if (!table || !row) throw new Error('TableCell must be rendered inside <TableRow>.');
  const columnIndex = table.columnIds.indexOf(columnId);
  const id = `${table.baseId}-cell-${row.rowKey}-${columnId}`;
  const result = useTableCell({
    id,
    rowKey: row.rowKey,
    columnKey: columnId,
    rowIndex: row.rowIndex,
    columnIndex: columnIndex + 1,
    isRowHeader,
  });
  const localRef = useRef<HTMLTableCellElement>(null);
  useEffect(() => {
    if (!localRef.current) return;
    // The grid is a single tab stop; nested controls are reached with F2.
    const controls = Array.from(
      localRef.current.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea'),
    );
    const previous = controls.map((control) => control.getAttribute('tabindex'));
    controls.forEach((control) => control.setAttribute('tabindex', '-1'));
    return () =>
      controls.forEach((control, index) => {
        if (previous[index] == null) control.removeAttribute('tabindex');
        else control.setAttribute('tabindex', previous[index]!);
      });
  }, [children]);
  const common = {
    ...result.gridCellProps,
    className,
    'data-focused': table.focusedCellId === id || undefined,
    ref: localRef,
    style: { width: px(table.getWidth(columnId)) },
  } as JSX.TdHTMLAttributes<HTMLTableCellElement>;
  return isRowHeader ? <th {...common}>{children}</th> : <td {...common}>{children}</td>;
}

export function TableSelectionCheckbox() {
  const table = useContext(TableContext);
  const row = useContext(RowContext);
  if (!table || !row) throw new Error('TableSelectionCheckbox must be rendered inside <TableRow>.');
  const result = useTableSelectionCheckbox({
    isSelected: table.selectedKeys.has(row.rowKey),
    isDisabled: row.isDisabled || table.selectionMode === 'none',
    label: `Select ${row.label}`,
    onChange: () => table.toggle(row.rowKey),
  });
  return <input {...result.checkboxProps} />;
}

export function TableSelectAllCheckbox() {
  const table = useTableContext('TableSelectAllCheckbox');
  const selectedCount = table.enabledRowKeys.filter((key) => table.selectedKeys.has(key)).length;
  const ref = useRef<HTMLInputElement>(null);
  const result = useTableSelectAllCheckbox(
    {
      selectedCount,
      rowCount: table.enabledRowKeys.length,
      selectionMode: table.selectionMode,
      isDisabled: table.isDisabled,
      onChange: table.selectAll,
    },
    ref,
  );
  return <input {...result.checkboxProps} ref={ref} tabIndex={-1} />;
}

export interface TableColumnResizerProps {
  columnId: string;
  label: string;
  value: number;
  minValue?: number;
  maxValue?: number;
  className?: string;
}

/**
 * A column resizer. Drag it with a pointer, or press F2 on the column header to focus it, use
 * the arrow keys to resize, and press Enter or Escape to return to the table.
 */
export function TableColumnResizer({
  columnId,
  label,
  value,
  minValue,
  maxValue,
  className,
}: TableColumnResizerProps) {
  const table = useTableContext('TableColumnResizer');
  const result = useTableColumnResize({
    columnKey: columnId,
    value,
    minValue,
    maxValue,
    triggerRef: table.tableRef,
    'aria-label': label,
    onResizeStart: table.resizeStart,
    onResize: table.setWidth,
    onResizeEnd: table.resizeEnd,
  });
  return (
    <>
      <VisuallyHidden>
        <input {...result.inputProps} tabIndex={-1} />
      </VisuallyHidden>
      <span
        {...result.resizerProps}
        aria-hidden="true"
        className={className}
        data-mouse-resizing={result.isMouseResizing || undefined}
        data-resizing={result.isResizing || undefined}
      />
    </>
  );
}
