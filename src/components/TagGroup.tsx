import { createContext, Fragment, toChildArray } from 'preact';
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
import { useTag, useTagGroup } from '../collections/useTagGroup';
import type { SelectionMode } from '../collections/useListBox';
import { mergeRefs } from '../utils/mergeRefs';
import { mergeProps } from '../utils/mergeProps';

interface TagContextValue {
  baseId: string;
  focusedKey?: string;
  manager: CollectionSelectionManager;
  isDisabled: boolean;
  disabledBehavior: DisabledBehavior;
  allowsRemoving: boolean;
  hasListAction: boolean;
  focus(key: string): void;
  action(key: string): void;
  remove(keys: Set<string>): void;
}

const TagContext = /* @__PURE__ */ createContext<TagContextValue | null>(null);

export interface TagGroupProps extends Omit<
  JSX.HTMLAttributes<HTMLDivElement>,
  'aria-label' | 'aria-labelledby' | 'label' | 'onChange'
> {
  children?: ComponentChildren;
  label?: ComponentChildren;
  description?: ComponentChildren;
  errorMessage?: ComponentChildren;
  emptyState?: ComponentChildren;
  isInvalid?: boolean;
  isDisabled?: boolean;
  selectionMode?: SelectionMode;
  selectionBehavior?: SelectionBehavior;
  selectedKeys?: Iterable<string>;
  defaultSelectedKeys?: Iterable<string>;
  disallowEmptySelection?: boolean;
  disabledKeys?: Iterable<string>;
  disabledBehavior?: DisabledBehavior;
  escapeKeyBehavior?: 'clearSelection' | 'none';
  elementRef?: Ref<HTMLDivElement>;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  onSelectionChange?: (keys: Set<string>) => void;
  onAction?: (key: string) => void;
  onRemove?: (keys: Set<string>) => void;
}

export function TagGroup({
  children,
  label,
  description,
  errorMessage,
  emptyState = 'No tags',
  isInvalid,
  isDisabled = false,
  selectionMode = 'none',
  selectionBehavior,
  selectedKeys,
  defaultSelectedKeys,
  disallowEmptySelection,
  disabledKeys,
  disabledBehavior,
  escapeKeyBehavior,
  elementRef,
  onSelectionChange,
  onAction,
  onRemove,
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  ...domProps
}: TagGroupProps) {
  const localRef = useRef<HTMLDivElement>(null);
  const baseId = `preact-a11y-tags-${useId()}`;
  const prefix = `${baseId}-tag-`;
  const [focusedKey, setFocusedKey] = useState<string>();
  const tagCount = toChildArray(children).filter(
    (child) => typeof child === 'object' && child != null && child.type === Tag,
  ).length;
  const tags = () =>
    Array.from(
      localRef.current?.querySelectorAll<HTMLElement>('[role="row"][data-tag-key]') ?? [],
    ).filter((tag) => tag.id.startsWith(prefix));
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
    getKeys: () => tags().map((tag) => tag.dataset.tagKey!),
    isItemDisabled: (key) =>
      localRef.current?.ownerDocument.getElementById(`${prefix}${key}`)?.dataset.itemDisabled ===
      'true',
  });

  function remove(keys: Set<string>) {
    if (!isDisabled) onRemove?.(keys);
  }

  const context: TagContextValue = {
    baseId,
    focusedKey,
    manager,
    isDisabled,
    disabledBehavior: disabledBehavior ?? 'all',
    allowsRemoving: Boolean(onRemove),
    hasListAction: Boolean(onAction),
    focus: setFocusedKey,
    action: (key) => onAction?.(key),
    remove,
  };
  const result = useTagGroup(
    {
      focusedKey: focusedKey ? `${prefix}${focusedKey}` : undefined,
      tagCount,
      selectionMode,
      selectionBehavior,
      selectionManager: prefixSelectionManager(manager, prefix),
      isDisabled,
      escapeKeyBehavior,
      disallowEmptySelection,
      label,
      description,
      errorMessage,
      isInvalid,
      id: id as string | undefined,
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledby,
      onFocusedKeyChange: (domKey) => setFocusedKey(domKey.slice(prefix.length)),
      onFocusedKeyClear: () => setFocusedKey(undefined),
      onRemove: onRemove
        ? (ids) => remove(new Set(Array.from(ids, (domKey) => domKey.slice(prefix.length))))
        : undefined,
    },
    localRef,
  );
  return (
    <TagContext.Provider value={context}>
      <Fragment>
        {label != null && <span {...result.labelProps}>{label}</span>}
        <div
          {...mergeProps<Record<string, unknown>>(
            domProps as Record<string, unknown>,
            result.gridProps as Record<string, unknown>,
          )}
          data-disabled={isDisabled || undefined}
          data-empty={tagCount === 0 || undefined}
          ref={mergeRefs(localRef, elementRef)}
        >
          {tagCount ? children : emptyState}
        </div>
        {description != null && <div {...result.descriptionProps}>{description}</div>}
        {isInvalid && errorMessage != null && (
          <div {...result.errorMessageProps}>{errorMessage}</div>
        )}
      </Fragment>
    </TagContext.Provider>
  );
}

export interface TagProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, 'id'> {
  id: string;
  children: ComponentChildren;
  textValue?: string;
  isDisabled?: boolean;
  onAction?: () => void;
}

export function Tag({
  id,
  children,
  textValue,
  isDisabled = false,
  onAction,
  ...domProps
}: TagProps) {
  const context = useContext(TagContext);
  if (!context) throw new Error('Tag must be rendered inside <TagGroup>.');
  const { manager } = context;
  const label = textValue ?? (typeof children === 'string' ? children : id);
  const disabled =
    context.isDisabled ||
    manager.isDisabled(id) ||
    (isDisabled && context.disabledBehavior === 'all');
  const hasAction = Boolean(onAction) || context.hasListAction;
  const result = useTag({
    id: `${context.baseId}-tag-${id}`,
    key: id,
    label,
    textValue: textValue ?? (typeof children === 'string' ? children : undefined),
    selectionManager: manager,
    isFocused: context.focusedKey === id,
    isDisabled: disabled,
    allowsRemoving: context.allowsRemoving,
    onAction: hasAction
      ? () => {
          onAction?.();
          context.action(id);
        }
      : undefined,
    onFocus: context.focus,
    onRemove: () => context.remove(new Set([id])),
  });
  return (
    <div
      {...mergeProps<Record<string, unknown>>(
        domProps as Record<string, unknown>,
        result.rowProps as Record<string, unknown>,
      )}
      data-allows-removing={result.allowsRemoving || undefined}
      data-disabled={disabled || undefined}
      data-focused={result.isFocused || undefined}
      data-item-disabled={isDisabled || undefined}
      data-selected={result.isSelected || undefined}
      data-tag-key={id}
      data-text-value={label}
    >
      <div {...result.gridCellProps}>
        {children}
        {result.allowsRemoving && <button {...result.removeButtonProps}>×</button>}
      </div>
    </div>
  );
}
