/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject, TargetedKeyboardEvent } from '../preactTypes';
import { useCheckbox } from '../hooks/useCheckbox';
import { useLocale } from '../i18n/I18nProvider';
import { mergeProps } from '../utils/mergeProps';
import type { CollectionSelectionManager, SelectionBehavior, SelectionMode } from './selection';
import { useCollectionNavigation } from './useCollectionNavigation';
import { pressFocusedItem, useSelectableItem } from './useSelectableItem';

export interface AriaGridListProps {
  /** DOM id of the focused row. */
  focusedKey?: string;
  selectionMode?: SelectionMode;
  selectionBehavior?: SelectionBehavior;
  /**
   * Selection state contract. When provided, the grid list implements React Aria's full selection
   * model (range selection, select all, selection follows focus, primary/secondary actions, ...).
   */
  selectionManager?: CollectionSelectionManager;
  isDisabled?: boolean;
  keyboardNavigationBehavior?: 'arrow' | 'tab';
  layout?: 'stack' | 'grid';
  orientation?: 'horizontal' | 'vertical';
  escapeKeyBehavior?: 'clearSelection' | 'none';
  shouldFocusWrap?: boolean;
  selectOnFocus?: boolean;
  disallowTypeAhead?: boolean;
  disallowEmptySelection?: boolean;
  disallowSelectAll?: boolean;
  autoFocus?: boolean | 'first' | 'last';
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  onFocusedKeyChange?: (key: string) => void;
  /** Called when the focused row is removed and no other row can receive focus. */
  onFocusedKeyClear?: () => void;
  /** Legacy Space handler, used when no `selectionManager` is provided. */
  onSelectionAction?: (key: string) => void;
  /** Legacy Enter handler, used when no `selectionManager` is provided. */
  onAction?: (key: string) => void;
  /** Legacy Escape handler, used when no `selectionManager` is provided. */
  onClearSelection?: () => void;
}

const focusableSelector =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Focusable descendants of a row, including ones removed from the tab order by the grid. */
export function rowFocusables(row: HTMLElement): HTMLElement[] {
  return Array.from(row.querySelectorAll<HTMLElement>(focusableSelector)).filter(
    (element) => element.getAttribute('aria-hidden') !== 'true',
  );
}

function tabbables(row: HTMLElement): HTMLElement[] {
  return Array.from(row.querySelectorAll<HTMLElement>(focusableSelector)).filter(
    (element) => element.getAttribute('tabindex') !== '-1',
  );
}

export function useGridList(props: AriaGridListProps, ref: RefObject<HTMLElement>) {
  const { direction } = useLocale();
  const manager = props.selectionManager;
  const layout = props.layout ?? 'stack';
  const orientation = props.orientation ?? 'vertical';
  // Left/Right navigate between rows in grid and horizontal layouts, so children use Tab.
  const keyboardNavigationBehavior =
    layout === 'grid' || orientation === 'horizontal'
      ? 'tab'
      : (props.keyboardNavigationBehavior ?? 'arrow');

  const getRows = () =>
    Array.from(ref.current?.querySelectorAll<HTMLElement>('[role="row"][data-grid-key]') ?? []);
  const getRow = (key: string | undefined) =>
    key == null ? undefined : getRows().find((row) => row.id === key);

  const navigation = useCollectionNavigation({
    ref,
    getItems: getRows,
    getKey: (row) => row.id || undefined,
    focusedKey: props.focusedKey,
    onFocusedKeyChange: props.onFocusedKeyChange,
    onFocusedKeyClear: props.onFocusedKeyClear,
    selectionManager: manager,
    orientation,
    layout,
    shouldFocusWrap: props.shouldFocusWrap,
    selectOnFocus:
      props.selectOnFocus ??
      (manager ? (props.selectionBehavior ?? manager.selectionBehavior) === 'replace' : false),
    disallowSelectAll: props.disallowSelectAll,
    disallowEmptySelection: props.disallowEmptySelection,
    escapeKeyBehavior: props.escapeKeyBehavior,
    onClearSelection: props.onClearSelection,
    disallowTypeAhead: props.disallowTypeAhead,
    autoFocus: props.autoFocus,
  });

  function onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
    const grid = ref.current;
    if (props.isDisabled || !grid) return;
    const row = getRow(props.focusedKey);
    const fromGrid = event.target === event.currentTarget;
    const rtl = direction === 'rtl';

    if (!fromGrid && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      if (event.altKey) return;
      // Leave the row's child and move to the row above/below.
      event.preventDefault();
      navigation.onKeyDown(event);
      grid.focus();
      return;
    }

    if (
      keyboardNavigationBehavior === 'arrow' &&
      (event.key === 'ArrowLeft' || event.key === 'ArrowRight') &&
      row
    ) {
      const focusables = rowFocusables(row);
      if (!focusables.length) return;
      const active = document.activeElement as HTMLElement | null;
      const focusIndex = active ? focusables.indexOf(active) : -1;
      if (!fromGrid && focusIndex < 0) return;
      const forward = (event.key === 'ArrowRight') !== rtl;
      event.preventDefault();
      event.stopPropagation();
      if (forward) {
        if (focusIndex < focusables.length - 1) focusables[focusIndex + 1]!.focus();
        else grid.focus();
      } else if (focusIndex < 0) focusables.at(-1)!.focus();
      else if (focusIndex === 0) grid.focus();
      else focusables[focusIndex - 1]!.focus();
      return;
    }

    if (event.key === 'Tab' && keyboardNavigationBehavior === 'tab') {
      const children = row ? tabbables(row) : [];
      const active = document.activeElement as HTMLElement | null;
      const index = active ? children.indexOf(active) : -1;
      if (fromGrid && !event.shiftKey && children.length) {
        event.preventDefault();
        children[0]!.focus();
        return;
      }
      if (!fromGrid && index >= 0) {
        if (event.shiftKey && index === 0) {
          event.preventDefault();
          grid.focus();
          return;
        }
        if (!event.shiftKey && index < children.length - 1) return;
      }
      if (!event.shiftKey) {
        // Let the browser move focus after the last tabbable element in the grid.
        const all = tabbables(grid);
        const last = all.at(-1);
        if (last && last !== active) last.focus();
      }
      return;
    }

    if (!fromGrid && event.key !== 'Escape') return;
    if (navigation.onKeyDown(event)) return;

    if ((event.key === ' ' || event.key === 'Enter') && props.focusedKey) {
      if (pressFocusedItem(row, event)) return;
      if (manager || event.isComposing) return;
      event.preventDefault();
      if (event.repeat) return;
      if (event.key === 'Enter' && props.onAction) props.onAction(props.focusedKey);
      else props.onSelectionAction?.(props.focusedKey);
    }
  }

  return {
    gridProps: {
      id: props.id,
      role: 'grid' as const,
      tabIndex: props.isDisabled ? undefined : 0,
      'aria-activedescendant': props.focusedKey,
      'aria-disabled': props.isDisabled || undefined,
      'aria-label': props['aria-label'],
      'aria-labelledby': props['aria-labelledby'],
      'aria-describedby': props['aria-describedby'],
      'aria-multiselectable':
        (manager?.selectionMode ?? props.selectionMode) === 'multiple' || undefined,
      onKeyDown,
      onFocus(event) {
        if (!props.isDisabled) navigation.onFocus(event);
      },
    } satisfies JSX.HTMLAttributes<HTMLElement>,
  };
}

export interface AriaGridListItemProps {
  id: string;
  key: string;
  isSelected?: boolean;
  isFocused?: boolean;
  isDisabled?: boolean;
  descriptionId?: string;
  /** Text used as the row's accessible name and for typeahead. */
  textValue?: string;
  'aria-label'?: string;
  /** Selection state contract shared with the grid list. */
  selectionManager?: CollectionSelectionManager;
  /** Legacy click handler, used when no `selectionManager` is provided. */
  onSelect?: (key: string) => void;
  /** Row action. With a `selectionManager` it follows React Aria's primary/secondary action model. */
  onAction?: (key: string) => void;
  onFocus?: (key: string) => void;
  /** Whether hovering the row moves focus to it. Defaults to true. */
  shouldFocusOnHover?: boolean;
}

export function isInteractiveTarget(target: EventTarget | null, row: HTMLElement): boolean {
  if (!(target instanceof Element) || target === row) return false;
  const interactive = target.closest(
    'button, a, input, select, textarea, [role="button"], [role="checkbox"], [role="link"], [role="row"]',
  );
  return Boolean(interactive && interactive !== row && row.contains(interactive));
}

export function useGridListItem(props: AriaGridListItemProps) {
  const manager = props.selectionManager;
  const isDisabled = Boolean(props.isDisabled) || Boolean(manager?.isDisabled(props.key));
  const item = useSelectableItem({
    key: props.key,
    selectionManager: manager,
    isDisabled,
    onAction: props.onAction ? () => props.onAction!(props.key) : undefined,
    onFocus: () => props.onFocus?.(props.key),
    shouldIgnoreTarget: isInteractiveTarget,
  });
  const isSelected = props.isSelected ?? manager?.isSelected(props.key) ?? false;
  const ariaSelected = manager
    ? manager.canSelectItem(props.key)
      ? isSelected
      : undefined
    : props.isSelected;

  const legacyProps: JSX.HTMLAttributes<HTMLElement> = {
    onClick(event) {
      if (isDisabled || isInteractiveTarget(event.target, event.currentTarget)) return;
      props.onFocus?.(props.key);
      props.onSelect?.(props.key);
    },
    onDblClick(event) {
      if (isDisabled || isInteractiveTarget(event.target, event.currentTarget)) return;
      props.onAction?.(props.key);
    },
  };

  return {
    rowProps: mergeProps<Record<string, unknown>>(
      (manager ? item.itemProps : legacyProps) as Record<string, unknown>,
      {
        id: props.id,
        role: 'row' as const,
        'aria-selected': ariaSelected,
        'aria-disabled': isDisabled || undefined,
        'aria-label': props['aria-label'] ?? props.textValue,
        onPointerMove() {
          if (!isDisabled && props.shouldFocusOnHover !== false) props.onFocus?.(props.key);
        },
      },
    ) as JSX.HTMLAttributes<HTMLElement>,
    gridCellProps: {
      role: 'gridcell' as const,
      'aria-colindex': 1,
      'aria-describedby': props.descriptionId,
    } satisfies JSX.HTMLAttributes<HTMLElement>,
    descriptionProps: {
      id: props.descriptionId,
    } satisfies JSX.HTMLAttributes<HTMLElement>,
    isSelected,
    isDisabled,
    isFocused: props.isFocused ?? false,
    allowsSelection: manager ? item.allowsSelection : !isDisabled,
    hasAction: manager ? item.hasAction : Boolean(props.onAction),
  };
}

export interface AriaGridListSectionProps {
  id: string;
  hasHeading?: boolean;
  'aria-label'?: string;
}

export function useGridListSection(props: AriaGridListSectionProps) {
  const headingId = `${props.id}-heading`;
  return {
    rowProps: { role: 'row' as const } satisfies JSX.HTMLAttributes<HTMLElement>,
    rowHeaderProps: {
      id: headingId,
      role: 'rowheader' as const,
    } satisfies JSX.HTMLAttributes<HTMLElement>,
    rowGroupProps: {
      role: 'rowgroup' as const,
      'aria-label': props['aria-label'],
      'aria-labelledby': props['aria-label'] || props.hasHeading === false ? undefined : headingId,
    } satisfies JSX.HTMLAttributes<HTMLElement>,
  };
}

export interface AriaGridListSelectionCheckboxProps {
  isSelected: boolean;
  isDisabled?: boolean;
  'aria-label': string;
  onChange: (isSelected: boolean) => void;
}

export interface GridListSelectionCheckboxAria {
  checkboxProps: JSX.InputHTMLAttributes<HTMLInputElement>;
  isSelected: boolean;
  isDisabled: boolean;
}

export function useGridListSelectionCheckbox(
  props: AriaGridListSelectionCheckboxProps,
): GridListSelectionCheckboxAria {
  const checkbox = useCheckbox(props);
  return {
    checkboxProps: {
      ...checkbox.inputProps,
      'aria-label': props['aria-label'],
    } satisfies JSX.InputHTMLAttributes<HTMLInputElement>,
    isSelected: checkbox.isSelected,
    isDisabled: checkbox.isDisabled,
  };
}
