import { createContext, toChildArray } from 'preact';
import type { ComponentChildren, Ref } from 'preact';
import type { JSX } from '../preactTypes';
import { useContext, useId, useRef, useState } from 'preact/hooks';
import {
  prefixSelectionManager,
  useCollectionSelection,
  type CollectionSelectionManager,
  type DisabledBehavior,
  type SelectionBehavior,
} from '../collections/selection';
import { useListBox, useOption, type SelectionMode } from '../collections/useListBox';
import { useListBoxSection } from '../collections/useListBoxSection';
import { mergeRefs } from '../utils/mergeRefs';
import { mergeProps } from '../utils/mergeProps';

interface ListBoxContextValue {
  baseId: string;
  focusedKey: string | undefined;
  manager: CollectionSelectionManager;
  isDisabled: boolean;
  disabledBehavior: DisabledBehavior;
  hasListAction: boolean;
  shouldFocusOnHover: boolean;
  focus(key: string): void;
  action(key: string): void;
}

const ListBoxContext = /* @__PURE__ */ createContext<ListBoxContextValue | null>(null);

export interface ListBoxProps extends Omit<
  JSX.HTMLAttributes<HTMLDivElement>,
  'aria-label' | 'aria-labelledby' | 'autoFocus' | 'defaultValue' | 'onChange'
> {
  children?: ComponentChildren;
  autoFocus?: boolean | 'first' | 'last';
  selectionMode?: SelectionMode;
  /** How multiple selection behaves for pointer and focus interactions. Defaults to `toggle`. */
  selectionBehavior?: SelectionBehavior;
  selectedKeys?: Iterable<string>;
  defaultSelectedKeys?: Iterable<string>;
  disallowEmptySelection?: boolean;
  /**
   * Whether pressing an already selected option reports `onSelectionChange` again. Defaults to
   * true for single selection with `disallowEmptySelection` (e.g. inside a Select).
   */
  allowDuplicateSelectionEvents?: boolean;
  disabledKeys?: Iterable<string>;
  /** Whether disabled keys block all interaction or only selection. Defaults to `all`. */
  disabledBehavior?: DisabledBehavior;
  isDisabled?: boolean;
  orientation?: 'horizontal' | 'vertical';
  layout?: 'stack' | 'grid';
  shouldFocusWrap?: boolean;
  shouldFocusOnHover?: boolean;
  escapeKeyBehavior?: 'clearSelection' | 'none';
  disallowTypeAhead?: boolean;
  /** Rendered when the listbox has no options. */
  renderEmptyState?: () => ComponentChildren;
  elementRef?: Ref<HTMLDivElement>;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  onSelectionChange?: (keys: Set<string>) => void;
  onAction?: (key: string) => void;
}

export function ListBox({
  children,
  autoFocus,
  selectionMode = 'single',
  selectionBehavior,
  selectedKeys,
  defaultSelectedKeys,
  disallowEmptySelection,
  allowDuplicateSelectionEvents,
  disabledKeys,
  disabledBehavior,
  isDisabled = false,
  orientation = 'vertical',
  layout,
  shouldFocusWrap,
  shouldFocusOnHover = true,
  escapeKeyBehavior,
  disallowTypeAhead,
  renderEmptyState,
  elementRef,
  onSelectionChange,
  onAction,
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  ...domProps
}: ListBoxProps) {
  const localRef = useRef<HTMLDivElement>(null);
  const [focusedKey, setFocusedKey] = useState<string>();
  const baseId = `preact-a11y-listbox-${useId()}`;
  const prefix = `${baseId}-option-`;
  const options = () =>
    Array.from(
      localRef.current?.querySelectorAll<HTMLElement>('[role="option"][data-key]') ?? [],
    ).filter((option) => option.dataset.key!.startsWith(prefix));

  const manager = useCollectionSelection({
    selectionMode,
    selectionBehavior,
    disallowEmptySelection,
    allowDuplicateSelectionEvents:
      allowDuplicateSelectionEvents ?? (selectionMode === 'single' && !!disallowEmptySelection),
    selectedKeys,
    defaultSelectedKeys,
    onSelectionChange,
    disabledKeys,
    disabledBehavior,
    isDisabled,
    getKeys: () => options().map((option) => option.dataset.key!.slice(prefix.length)),
    isItemDisabled: (key) =>
      localRef.current?.ownerDocument.getElementById(`${prefix}${key}`)?.dataset.itemDisabled ===
      'true',
  });

  const context: ListBoxContextValue = {
    baseId,
    focusedKey,
    manager,
    isDisabled,
    disabledBehavior: disabledBehavior ?? 'all',
    hasListAction: Boolean(onAction),
    shouldFocusOnHover,
    focus: setFocusedKey,
    action: (key) => onAction?.(key),
  };
  const { listBoxProps } = useListBox(
    {
      focusedKey: focusedKey ? `${prefix}${focusedKey}` : undefined,
      autoFocus,
      selectionMode,
      selectionBehavior,
      selectionManager: prefixSelectionManager(manager, prefix),
      orientation,
      layout,
      isDisabled,
      shouldFocusWrap,
      escapeKeyBehavior,
      disallowEmptySelection,
      disallowTypeAhead,
      id: id as string | undefined,
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledby,
      onFocusedKeyChange(domKey) {
        setFocusedKey(domKey.slice(prefix.length));
      },
      onFocusedKeyClear() {
        setFocusedKey(undefined);
      },
    },
    localRef,
  );

  const isEmpty = toChildArray(children).length === 0;
  return (
    <ListBoxContext.Provider value={context}>
      <div
        {...mergeProps<Record<string, unknown>>(
          domProps as Record<string, unknown>,
          listBoxProps as Record<string, unknown>,
        )}
        data-disabled={isDisabled || undefined}
        data-empty={isEmpty || undefined}
        data-layout={layout ?? 'stack'}
        data-orientation={orientation}
        ref={mergeRefs(localRef, elementRef)}
      >
        {isEmpty ? renderEmptyState?.() : children}
      </div>
    </ListBoxContext.Provider>
  );
}

export interface OptionProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, 'id'> {
  id: string;
  children: ComponentChildren;
  /** Text used for typeahead and the accessible name when children are not plain text. */
  textValue?: string;
  isDisabled?: boolean;
  onAction?: () => void;
}

export function Option({
  id,
  children,
  textValue,
  isDisabled = false,
  onAction,
  ...domProps
}: OptionProps) {
  const context = useContext(ListBoxContext);
  if (!context) throw new Error('Option must be rendered inside <ListBox>.');
  const { manager } = context;
  const isFocused = context.focusedKey === id;
  const optionId = `${context.baseId}-option-${id}`;
  const disabled =
    context.isDisabled ||
    manager.isDisabled(id) ||
    (isDisabled && context.disabledBehavior === 'all');
  const hasAction = Boolean(onAction) || context.hasListAction;
  const result = useOption({
    id: optionId,
    key: id,
    selectionManager: manager,
    isFocused,
    isDisabled: disabled,
    textValue,
    shouldFocusOnHover: context.shouldFocusOnHover,
    onAction: hasAction
      ? () => {
          onAction?.();
          context.action(id);
        }
      : undefined,
    onFocus: context.focus,
  });

  return (
    <div
      {...mergeProps<Record<string, unknown>>(
        domProps as Record<string, unknown>,
        result.optionProps as Record<string, unknown>,
      )}
      data-disabled={disabled || undefined}
      data-item-disabled={isDisabled || undefined}
      data-focused={isFocused || undefined}
      data-key={optionId}
      data-selected={result.isSelected || undefined}
      data-selection-mode={manager.selectionMode === 'none' ? undefined : manager.selectionMode}
    >
      {children}
    </div>
  );
}

/** React Aria Components name for `Option`. */
export const ListBoxItem = Option;
export type ListBoxItemProps = OptionProps;

export interface ListBoxSectionProps extends Omit<
  JSX.HTMLAttributes<HTMLDivElement>,
  'aria-label' | 'children'
> {
  /** Visual heading; it labels the section group. */
  heading?: ComponentChildren;
  children: ComponentChildren;
  'aria-label'?: string;
}

export function ListBoxSection({
  heading,
  children,
  'aria-label': ariaLabel,
  ...domProps
}: ListBoxSectionProps) {
  const section = useListBoxSection({ heading, 'aria-label': ariaLabel });
  return (
    <div {...domProps} {...section.itemProps}>
      {heading != null && heading !== false && <div {...section.headingProps}>{heading}</div>}
      <div {...section.groupProps}>{children}</div>
    </div>
  );
}
