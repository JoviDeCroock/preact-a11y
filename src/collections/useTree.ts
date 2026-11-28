import type { JSX, RefObject, TargetedKeyboardEvent } from '../preactTypes';
import { useButton } from '../hooks/useButton';
import { useLocale } from '../i18n/I18nProvider';
import {
  useGridList,
  useGridListItem,
  type AriaGridListItemProps,
  type AriaGridListProps,
} from './useGridList';

export interface AriaTreeProps extends Omit<AriaGridListProps, 'shouldFocusWrap'> {
  getParentKey?: (key: string) => string | undefined;
  getFirstChildKey?: (key: string) => string | undefined;
  isExpanded?: (key: string) => boolean;
  isExpandable?: (key: string) => boolean;
  onExpandedChange?: (key: string, expanded: boolean) => void;
}

function focusableChildren(row: HTMLElement | undefined): HTMLElement[] {
  if (!row) return [];
  return Array.from(
    row.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((element) => !element.hasAttribute('data-tree-expand-button'));
}

export function useTree(props: AriaTreeProps, ref: RefObject<HTMLElement>) {
  const { direction } = useLocale();
  const expandKey = direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
  const collapseKey = direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
  const grid = useGridList({ ...props, keyboardNavigationBehavior: 'tab' }, ref);
  const baseKeyDown = grid.gridProps.onKeyDown as
    | ((event: TargetedKeyboardEvent<HTMLElement>) => void)
    | undefined;

  return {
    gridProps: {
      ...grid.gridProps,
      role: 'treegrid' as const,
      onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
        const fromTree = event.target === event.currentTarget;
        const key = props.focusedKey;
        if (event.key === 'Escape' && !fromTree) {
          event.preventDefault();
          ref.current?.focus();
          return;
        }
        if (fromTree && event.key === 'F2' && key) {
          const row = Array.from(
            ref.current?.querySelectorAll<HTMLElement>('[role="row"]') ?? [],
          ).find((candidate) => candidate.id === key);
          const target = focusableChildren(row)[0];
          if (target) {
            event.preventDefault();
            target.focus();
          }
          return;
        }
        if (props.isDisabled) return;
        if (fromTree && key && event.key === expandKey && props.isExpandable?.(key)) {
          event.preventDefault();
          if (!props.isExpanded?.(key)) props.onExpandedChange?.(key, true);
          else {
            const child = props.getFirstChildKey?.(key);
            if (child) props.onFocusedKeyChange?.(child);
          }
          return;
        }
        if (fromTree && key && event.key === collapseKey) {
          event.preventDefault();
          if (props.isExpandable?.(key) && props.isExpanded?.(key)) {
            props.onExpandedChange?.(key, false);
            return;
          }
          const parent = props.getParentKey?.(key);
          if (parent) props.onFocusedKeyChange?.(parent);
          return;
        }
        if (fromTree && key && event.key === expandKey) {
          event.preventDefault();
          return;
        }
        baseKeyDown?.(event);
      },
    } satisfies JSX.HTMLAttributes<HTMLElement>,
  };
}

export interface AriaTreeItemProps extends AriaGridListItemProps {
  level: number;
  posInSet: number;
  setSize: number;
  isExpanded?: boolean;
  hasChildItems?: boolean;
  label: string;
  onToggle?: (expanded: boolean) => void;
}

export interface TreeItemAria {
  rowProps: JSX.HTMLAttributes<HTMLDivElement>;
  gridCellProps: JSX.HTMLAttributes<HTMLDivElement>;
  descriptionProps: JSX.HTMLAttributes<HTMLDivElement>;
  expandButtonProps: JSX.ButtonHTMLAttributes<HTMLButtonElement>;
  isSelected: boolean;
  isDisabled: boolean;
  isFocused: boolean;
}

export function useTreeItem(props: AriaTreeItemProps): TreeItemAria {
  const item = useGridListItem(props);
  const expand = useButton({
    isDisabled: item.isDisabled,
    onPress: () => {
      if (item.isDisabled) return;
      props.onToggle?.(!props.isExpanded);
      props.onFocus?.(props.key);
    },
  });
  return {
    ...item,
    rowProps: {
      ...item.rowProps,
      'aria-level': props.level,
      'aria-posinset': props.posInSet,
      'aria-setsize': props.setSize,
      'aria-expanded': props.hasChildItems ? (props.isExpanded ?? false) : undefined,
    } satisfies JSX.HTMLAttributes<HTMLElement>,
    expandButtonProps: {
      ...expand.buttonProps,
      tabIndex: -1,
      'data-tree-expand-button': '',
      'aria-label': `${props.isExpanded ? 'Collapse' : 'Expand'} ${props.label}`,
      'aria-expanded': props.hasChildItems ? (props.isExpanded ?? false) : undefined,
      // Keep DOM focus on the tree; the row becomes the active descendant instead.
      onMouseDown: (event: MouseEvent) => event.preventDefault(),
    } as JSX.ButtonHTMLAttributes<HTMLButtonElement>,
  };
}
