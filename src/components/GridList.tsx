import { createContext, toChildArray } from 'preact';
import type { ComponentChildren, Ref } from 'preact';
import type { JSX } from '../preactTypes';
import { useContext, useEffect, useId, useRef, useState } from 'preact/hooks';
import {
  prefixSelectionManager,
  useCollectionSelection,
  type CollectionSelectionManager,
  type DisabledBehavior,
  type SelectionBehavior,
} from '../collections/selection';
import {
  useGridList,
  useGridListItem,
  useGridListSection,
  useGridListSelectionCheckbox,
} from '../collections/useGridList';
import type { SelectionMode } from '../collections/useListBox';
import { mergeRefs } from '../utils/mergeRefs';
import { mergeProps } from '../utils/mergeProps';

interface GridContextValue {
  baseId: string;
  focusedKey?: string;
  manager: CollectionSelectionManager;
  keyboardNavigationBehavior: 'arrow' | 'tab';
  isDisabled: boolean;
  disabledBehavior: DisabledBehavior;
  hasListAction: boolean;
  focus(key: string): void;
  action(key: string): void;
}

const GridContext = /* @__PURE__ */ createContext<GridContextValue | null>(null);
const ItemContext = /* @__PURE__ */ createContext<{
  id: string;
  label: string;
  isDisabled: boolean;
} | null>(null);

export interface GridListProps extends Omit<
  JSX.HTMLAttributes<HTMLDivElement>,
  'aria-label' | 'aria-labelledby' | 'autoFocus' | 'onChange'
> {
  children?: ComponentChildren;
  selectionMode?: SelectionMode;
  selectionBehavior?: SelectionBehavior;
  selectedKeys?: Iterable<string>;
  defaultSelectedKeys?: Iterable<string>;
  disallowEmptySelection?: boolean;
  disabledKeys?: Iterable<string>;
  disabledBehavior?: DisabledBehavior;
  isDisabled?: boolean;
  keyboardNavigationBehavior?: 'arrow' | 'tab';
  layout?: 'stack' | 'grid';
  orientation?: 'horizontal' | 'vertical';
  shouldFocusWrap?: boolean;
  escapeKeyBehavior?: 'clearSelection' | 'none';
  disallowTypeAhead?: boolean;
  autoFocus?: boolean | 'first' | 'last';
  renderEmptyState?: () => ComponentChildren;
  elementRef?: Ref<HTMLDivElement>;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  onSelectionChange?: (keys: Set<string>) => void;
  onAction?: (key: string) => void;
}

export function GridList({
  children,
  selectionMode = 'single',
  selectionBehavior,
  selectedKeys,
  defaultSelectedKeys,
  disallowEmptySelection,
  disabledKeys,
  disabledBehavior,
  isDisabled = false,
  keyboardNavigationBehavior,
  layout,
  orientation,
  shouldFocusWrap,
  escapeKeyBehavior,
  disallowTypeAhead,
  autoFocus,
  renderEmptyState,
  elementRef,
  onSelectionChange,
  onAction,
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  ...domProps
}: GridListProps) {
  const localRef = useRef<HTMLDivElement>(null);
  const baseId = `preact-a11y-grid-${useId()}`;
  const prefix = `${baseId}-row-`;
  const [focusedKey, setFocusedKey] = useState<string>();
  const rows = () =>
    Array.from(
      localRef.current?.querySelectorAll<HTMLElement>('[role="row"][data-grid-key]') ?? [],
    ).filter((row) => row.id.startsWith(prefix));
  const manager = useCollectionSelection({
    selectionMode,
    selectionBehavior,
    disallowEmptySelection,
    selectedKeys,
    defaultSelectedKeys,
    onSelectionChange,
    disabledKeys,
    disabledBehavior,
    isDisabled,
    getKeys: () => rows().map((row) => row.dataset.gridKey!),
    isItemDisabled: (key) =>
      localRef.current?.ownerDocument.getElementById(`${prefix}${key}`)?.dataset.itemDisabled ===
      'true',
  });
  const effectiveNavigation =
    layout === 'grid' || orientation === 'horizontal'
      ? 'tab'
      : (keyboardNavigationBehavior ?? 'arrow');

  const context: GridContextValue = {
    baseId,
    focusedKey,
    manager,
    keyboardNavigationBehavior: effectiveNavigation,
    isDisabled,
    disabledBehavior: disabledBehavior ?? 'all',
    hasListAction: Boolean(onAction),
    focus: setFocusedKey,
    action: (key) => onAction?.(key),
  };
  const { gridProps } = useGridList(
    {
      focusedKey: focusedKey ? `${prefix}${focusedKey}` : undefined,
      selectionMode,
      selectionBehavior,
      selectionManager: prefixSelectionManager(manager, prefix),
      isDisabled,
      keyboardNavigationBehavior,
      layout,
      orientation,
      shouldFocusWrap,
      escapeKeyBehavior,
      disallowEmptySelection,
      disallowTypeAhead,
      autoFocus,
      id: id as string | undefined,
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledby,
      onFocusedKeyChange: (domKey) => setFocusedKey(domKey.slice(prefix.length)),
      onFocusedKeyClear: () => setFocusedKey(undefined),
    },
    localRef,
  );
  const isEmpty = toChildArray(children).length === 0;
  return (
    <GridContext.Provider value={context}>
      <div
        {...mergeProps<Record<string, unknown>>(
          domProps as Record<string, unknown>,
          gridProps as Record<string, unknown>,
        )}
        data-disabled={isDisabled || undefined}
        data-empty={isEmpty || undefined}
        data-layout={layout ?? 'stack'}
        data-orientation={orientation ?? 'vertical'}
        ref={mergeRefs(localRef, elementRef)}
      >
        {isEmpty ? renderEmptyState?.() : children}
      </div>
    </GridContext.Provider>
  );
}

export interface GridListItemProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, 'id'> {
  id: string;
  children: ComponentChildren;
  textValue?: string;
  description?: ComponentChildren;
  isDisabled?: boolean;
  onAction?: () => void;
  elementRef?: Ref<HTMLDivElement>;
}

export function GridListItem({
  id,
  children,
  textValue,
  description,
  isDisabled = false,
  onAction,
  elementRef,
  ...domProps
}: GridListItemProps) {
  const context = useContext(GridContext);
  if (!context) throw new Error('GridListItem must be rendered inside <GridList>.');
  const { manager } = context;
  const rowId = `${context.baseId}-row-${id}`;
  const localRef = useRef<HTMLDivElement>(null);
  const disabled =
    context.isDisabled ||
    manager.isDisabled(id) ||
    (isDisabled && context.disabledBehavior === 'all');
  const hasAction = Boolean(onAction) || context.hasListAction;
  const label = textValue ?? (typeof children === 'string' ? children : undefined);
  const result = useGridListItem({
    id: rowId,
    key: id,
    selectionManager: manager,
    isFocused: context.focusedKey === id,
    isDisabled: disabled,
    textValue: label,
    descriptionId: description == null ? undefined : `${rowId}-description`,
    onAction: hasAction
      ? () => {
          onAction?.();
          context.action(id);
        }
      : undefined,
    onFocus: context.focus,
  });
  useEffect(() => {
    if (!localRef.current) return;
    const elements = Array.from(
      localRef.current.querySelectorAll<HTMLElement>(
        'button, a[href], input, select, textarea, [tabindex]',
      ),
    ).filter((element) => element !== localRef.current);
    // Arrow navigation reaches children with the arrow keys, so they leave the tab order. With
    // Tab navigation only the focused row's children stay tabbable, so Tab exits after them.
    if (context.keyboardNavigationBehavior !== 'arrow' && !disabled && result.isFocused) return;
    const previous = elements.map((element) => element.getAttribute('tabindex'));
    elements.forEach((element) => element.setAttribute('tabindex', '-1'));
    return () => {
      elements.forEach((element, index) => {
        const value = previous[index];
        if (value == null) element.removeAttribute('tabindex');
        else element.setAttribute('tabindex', value);
      });
    };
  }, [children, context.keyboardNavigationBehavior, disabled, result.isFocused]);
  return (
    <ItemContext.Provider value={{ id, label: label ?? id, isDisabled: disabled }}>
      <div
        {...mergeProps<Record<string, unknown>>(
          domProps as Record<string, unknown>,
          result.rowProps as Record<string, unknown>,
        )}
        data-disabled={disabled || undefined}
        data-focused={result.isFocused || undefined}
        data-grid-key={id}
        data-item-disabled={isDisabled || undefined}
        data-selected={result.isSelected || undefined}
        data-selection-mode={manager.selectionMode === 'none' ? undefined : manager.selectionMode}
        data-text-value={label}
        ref={mergeRefs(localRef, elementRef)}
      >
        <div {...result.gridCellProps}>
          {children}
          {description != null && <div {...result.descriptionProps}>{description}</div>}
        </div>
      </div>
    </ItemContext.Provider>
  );
}

export interface GridListSelectionCheckboxProps extends Omit<
  JSX.InputHTMLAttributes<HTMLInputElement>,
  'checked' | 'onChange' | 'type'
> {
  'aria-label'?: string;
}

export function GridListSelectionCheckbox({
  'aria-label': ariaLabel,
  ...domProps
}: GridListSelectionCheckboxProps) {
  const grid = useContext(GridContext);
  const item = useContext(ItemContext);
  if (!grid || !item)
    throw new Error('GridListSelectionCheckbox must be rendered inside <GridListItem>.');
  const { checkboxProps } = useGridListSelectionCheckbox({
    isSelected: grid.manager.isSelected(item.id),
    isDisabled: item.isDisabled || !grid.manager.canSelectItem(item.id),
    'aria-label': ariaLabel ?? `Select ${item.label}`,
    onChange: () => {
      grid.focus(item.id);
      grid.manager.toggleSelection(item.id);
    },
  });
  return <input {...domProps} {...checkboxProps} />;
}

export interface GridListSectionProps {
  id: string;
  heading?: ComponentChildren;
  children: ComponentChildren;
  'aria-label'?: string;
  className?: string;
}

export function GridListSection({
  id,
  heading,
  children,
  className,
  ...props
}: GridListSectionProps) {
  const result = useGridListSection({
    id,
    hasHeading: heading != null,
    'aria-label': props['aria-label'],
  });
  return (
    <div {...result.rowGroupProps} className={className}>
      {heading != null && (
        <div {...result.rowProps}>
          <div {...result.rowHeaderProps}>{heading}</div>
        </div>
      )}
      {children}
    </div>
  );
}
