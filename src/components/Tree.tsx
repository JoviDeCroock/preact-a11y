import { toChildArray } from 'preact';
import type { ComponentChildren, Ref, VNode } from 'preact';
import type { JSX } from '../preactTypes';
import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import {
  prefixSelectionManager,
  useCollectionSelection,
  type CollectionSelectionManager,
  type DisabledBehavior,
  type SelectionBehavior,
} from '../collections/selection';
import { useTree, useTreeItem } from '../collections/useTree';
import type { SelectionMode } from '../collections/useListBox';
import { mergeRefs } from '../utils/mergeRefs';
import { mergeProps } from '../utils/mergeProps';

export interface TreeItemProps {
  id: string;
  title: ComponentChildren;
  children?: ComponentChildren;
  textValue?: string;
  description?: ComponentChildren;
  isDisabled?: boolean;
  hasChildItems?: boolean;
}

export function TreeItem(_props: TreeItemProps) {
  return null;
}

interface FlatTreeNode extends TreeItemProps {
  parentId?: string;
  level: number;
  posInSet: number;
  setSize: number;
}

function itemChildren(children: ComponentChildren): Array<VNode<TreeItemProps>> {
  const result: Array<VNode<TreeItemProps>> = [];
  for (const child of toChildArray(children)) {
    if (typeof child === 'object' && child != null && child.type === TreeItem) {
      result.push(child as VNode<TreeItemProps>);
    }
  }
  return result;
}

function flattenTree(
  children: ComponentChildren,
  expanded: Set<string>,
  parentId?: string,
  level = 1,
): FlatTreeNode[] {
  const items = itemChildren(children);
  return items.flatMap((item, index) => {
    const node: FlatTreeNode = {
      ...item.props,
      parentId,
      level,
      posInSet: index + 1,
      setSize: items.length,
    };
    return [
      node,
      ...(expanded.has(node.id) ? flattenTree(node.children, expanded, node.id, level + 1) : []),
    ];
  });
}

interface TreeRowProps {
  node: FlatTreeNode;
  baseId: string;
  manager: CollectionSelectionManager;
  isFocused: boolean;
  isExpanded: boolean;
  isDisabled: boolean;
  onFocus: (id: string) => void;
  onAction?: (id: string) => void;
  onToggle: (id: string, expanded: boolean) => void;
}

function TreeRow({
  node,
  baseId,
  manager,
  isFocused,
  isExpanded,
  isDisabled,
  onFocus,
  onAction,
  onToggle,
}: TreeRowProps) {
  const localRef = useRef<HTMLDivElement>(null);
  const rowId = `${baseId}-row-${node.id}`;
  const label = node.textValue ?? (typeof node.title === 'string' ? node.title : node.id);
  const hasChildren = node.hasChildItems || itemChildren(node.children).length > 0;
  const result = useTreeItem({
    id: rowId,
    key: node.id,
    label,
    textValue: node.textValue ?? (typeof node.title === 'string' ? node.title : undefined),
    level: node.level,
    posInSet: node.posInSet,
    setSize: node.setSize,
    selectionManager: manager,
    isFocused,
    isDisabled,
    isExpanded,
    hasChildItems: hasChildren,
    descriptionId: node.description == null ? undefined : `${rowId}-description`,
    onAction,
    onFocus,
    onToggle: (expanded) => onToggle(node.id, expanded),
  });
  useEffect(() => {
    if (!localRef.current) return;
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
  }, [node.title, isExpanded]);
  return (
    <div
      {...result.rowProps}
      data-disabled={result.isDisabled || undefined}
      data-expanded={(hasChildren && isExpanded) || undefined}
      data-focused={isFocused || undefined}
      data-grid-key={node.id}
      data-has-child-items={hasChildren || undefined}
      data-item-disabled={node.isDisabled || undefined}
      data-level={node.level}
      data-selected={result.isSelected || undefined}
      data-text-value={label}
      ref={localRef}
    >
      <div {...result.gridCellProps}>
        {hasChildren && <button {...result.expandButtonProps}>▸</button>}
        {node.title}
        {node.description != null && <div {...result.descriptionProps}>{node.description}</div>}
      </div>
    </div>
  );
}

export interface TreeProps extends Omit<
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
  escapeKeyBehavior?: 'clearSelection' | 'none';
  disallowTypeAhead?: boolean;
  autoFocus?: boolean | 'first' | 'last';
  renderEmptyState?: () => ComponentChildren;
  expandedKeys?: Iterable<string>;
  defaultExpandedKeys?: Iterable<string>;
  isDisabled?: boolean;
  elementRef?: Ref<HTMLDivElement>;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  onSelectionChange?: (keys: Set<string>) => void;
  onExpandedChange?: (keys: Set<string>) => void;
  onAction?: (key: string) => void;
}

export function Tree({
  children,
  selectionMode = 'single',
  selectionBehavior,
  selectedKeys,
  defaultSelectedKeys,
  disallowEmptySelection,
  disabledKeys,
  disabledBehavior,
  escapeKeyBehavior,
  disallowTypeAhead,
  autoFocus,
  renderEmptyState,
  expandedKeys,
  defaultExpandedKeys,
  isDisabled = false,
  elementRef,
  onSelectionChange,
  onExpandedChange,
  onAction,
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  ...domProps
}: TreeProps) {
  const localRef = useRef<HTMLDivElement>(null);
  const baseId = `preact-a11y-tree-${useId()}`;
  const prefix = `${baseId}-row-`;
  const [uncontrolledExpanded, setUncontrolledExpanded] = useState(
    () => new Set(defaultExpandedKeys),
  );
  const expanded = useMemo(
    () => (expandedKeys === undefined ? uncontrolledExpanded : new Set(expandedKeys)),
    [expandedKeys, uncontrolledExpanded],
  );
  const nodes = useMemo(() => flattenTree(children, expanded), [children, expanded]);
  const [focusedKey, setFocusedKey] = useState<string>();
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
    getKeys: () => nodes.map((node) => node.id),
    isItemDisabled: (key) => Boolean(nodes.find((node) => node.id === key)?.isDisabled),
  });

  function toggle(key: string, open: boolean) {
    const next = new Set(expanded);
    if (open) next.add(key);
    else next.delete(key);
    if (expandedKeys === undefined) setUncontrolledExpanded(next);
    onExpandedChange?.(next);
  }

  const domId = (key: string) => `${prefix}${key}`;
  const keyFromDom = (domKey: string) => domKey.slice(prefix.length);
  const isExpandable = (node: FlatTreeNode | undefined) =>
    Boolean(node && (node.hasChildItems || itemChildren(node.children).length));
  const result = useTree(
    {
      focusedKey: focusedKey ? domId(focusedKey) : undefined,
      selectionMode,
      selectionBehavior,
      selectionManager: prefixSelectionManager(manager, prefix),
      isDisabled,
      escapeKeyBehavior,
      disallowEmptySelection,
      disallowTypeAhead,
      autoFocus,
      id: id as string | undefined,
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledby,
      onFocusedKeyChange: (domKey) => setFocusedKey(keyFromDom(domKey)),
      onFocusedKeyClear: () => setFocusedKey(undefined),
      getParentKey(domKey) {
        const parent = nodes.find((node) => domId(node.id) === domKey)?.parentId;
        return parent ? domId(parent) : undefined;
      },
      getFirstChildKey(domKey) {
        const key = keyFromDom(domKey);
        const child = nodes.find((node) => node.parentId === key && !manager.isDisabled(node.id));
        return child ? domId(child.id) : undefined;
      },
      isExpanded: (domKey) => expanded.has(keyFromDom(domKey)),
      isExpandable: (domKey) => isExpandable(nodes.find((item) => domId(item.id) === domKey)),
      onExpandedChange: (domKey, open) => toggle(keyFromDom(domKey), open),
    },
    localRef,
  );

  return (
    <div
      {...mergeProps<Record<string, unknown>>(
        domProps as Record<string, unknown>,
        result.gridProps as Record<string, unknown>,
      )}
      data-disabled={isDisabled || undefined}
      data-empty={nodes.length === 0 || undefined}
      ref={mergeRefs(localRef, elementRef)}
    >
      {nodes.length === 0
        ? renderEmptyState?.()
        : nodes.map((node) => {
            const rowAction = onAction
              ? onAction
              : selectionMode === 'none' && isExpandable(node)
                ? (key: string) => toggle(key, !expanded.has(key))
                : undefined;
            return (
              <TreeRow
                baseId={baseId}
                isDisabled={
                  isDisabled ||
                  manager.isDisabled(node.id) ||
                  (Boolean(node.isDisabled) && (disabledBehavior ?? 'all') === 'all')
                }
                isExpanded={expanded.has(node.id)}
                isFocused={focusedKey === node.id}
                key={node.id}
                manager={manager}
                node={node}
                onAction={rowAction}
                onFocus={setFocusedKey}
                onToggle={toggle}
              />
            );
          })}
    </div>
  );
}
