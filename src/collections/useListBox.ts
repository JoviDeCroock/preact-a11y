/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject, TargetedKeyboardEvent } from '../preactTypes';
import { mergeProps } from '../utils/mergeProps';
import type { CollectionSelectionManager, SelectionBehavior, SelectionMode } from './selection';
import { useCollectionNavigation } from './useCollectionNavigation';
import { pressFocusedItem, useSelectableItem } from './useSelectableItem';

export type { SelectionMode } from './selection';

export interface AriaListBoxProps {
  /** Key (`data-key`, which should equal the option's DOM id) of the focused option. */
  focusedKey?: string;
  autoFocus?: boolean | 'first' | 'last';
  selectionMode?: SelectionMode;
  /** How pointer and focus interactions select options. Defaults to `toggle`. */
  selectionBehavior?: SelectionBehavior;
  /**
   * Selection state contract. When provided, the listbox implements React Aria's full selection
   * model (range selection, select all, Escape to clear, selection follows focus, ...).
   */
  selectionManager?: CollectionSelectionManager;
  orientation?: 'horizontal' | 'vertical';
  /** Grid layouts navigate spatially with the arrow keys. */
  layout?: 'stack' | 'grid';
  isDisabled?: boolean;
  shouldUseVirtualFocus?: boolean;
  shouldFocusWrap?: boolean;
  /** Whether selection should follow focus. Defaults to true for `selectionBehavior="replace"`. */
  selectOnFocus?: boolean;
  disallowTypeAhead?: boolean;
  disallowEmptySelection?: boolean;
  disallowSelectAll?: boolean;
  escapeKeyBehavior?: 'clearSelection' | 'none';
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  onFocusedKeyChange?: (key: string) => void;
  /** Called when the focused option is removed and no other option can receive focus. */
  onFocusedKeyClear?: () => void;
  /** Legacy Space/Enter handler, used when no `selectionManager` is provided. */
  onSelectionAction?: (key: string) => void;
  /** Legacy Escape handler, used when no `selectionManager` is provided. */
  onClearSelection?: () => void;
}

const optionSelector = '[role="option"]';

export function useListBox(props: AriaListBoxProps, ref: RefObject<HTMLElement>) {
  const orientation = props.orientation ?? 'vertical';
  const manager = props.selectionManager;
  const selectionMode = manager?.selectionMode ?? props.selectionMode ?? 'single';

  const getItems = () =>
    Array.from(ref.current?.querySelectorAll<HTMLElement>(optionSelector) ?? []).filter(
      (option) => option.dataset.key,
    );
  const getItem = (key: string | undefined) =>
    key == null ? undefined : getItems().find((option) => option.dataset.key === key);

  const navigation = useCollectionNavigation({
    ref,
    getItems,
    getKey: (option) => option.dataset.key,
    getTextValue: (option) => (option.dataset.textValue ?? option.textContent ?? '').trim(),
    focusedKey: props.focusedKey,
    onFocusedKeyChange: props.onFocusedKeyChange,
    onFocusedKeyClear: props.onFocusedKeyClear,
    selectionManager: manager,
    orientation,
    layout: props.layout,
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
    shouldUseVirtualFocus: props.shouldUseVirtualFocus,
  });

  function onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
    if (props.isDisabled || !ref.current) return;
    if (navigation.onKeyDown(event)) return;
    if ((event.key === 'Enter' || event.key === ' ') && props.focusedKey) {
      if (pressFocusedItem(getItem(props.focusedKey), event)) return;
      if (manager || event.isComposing) return;
      event.preventDefault();
      if (event.repeat) return;
      props.onSelectionAction?.(props.focusedKey);
    }
  }

  return {
    listBoxProps: {
      id: props.id,
      role: 'listbox' as const,
      tabIndex: props.isDisabled ? undefined : props.shouldUseVirtualFocus ? -1 : 0,
      'aria-activedescendant': props.focusedKey,
      'aria-disabled': props.isDisabled || undefined,
      'aria-label': props['aria-label'],
      'aria-labelledby': props['aria-labelledby'],
      'aria-describedby': props['aria-describedby'],
      'aria-multiselectable': selectionMode === 'multiple' || undefined,
      'aria-orientation': orientation,
      onKeyDown,
      onFocus(event) {
        if (!props.isDisabled) navigation.onFocus(event);
      },
    } satisfies JSX.HTMLAttributes<HTMLElement>,
  };
}

export interface AriaOptionProps {
  id: string;
  key: string;
  isSelected?: boolean;
  isFocused?: boolean;
  isDisabled?: boolean;
  /** Selection state contract shared with the listbox. */
  selectionManager?: CollectionSelectionManager;
  /** The listbox's selection mode, used when no `selectionManager` is provided. */
  selectionMode?: SelectionMode;
  /**
   * With a `selectionManager`, the option's action (Enter, click when not selecting, double click
   * in `replace` mode). Without one, called for any press (legacy behavior).
   */
  onAction?: (key: string) => void;
  /** Called when a press or hover should focus this option. */
  onFocus?: (key: string) => void;
  /** Whether hovering the option moves focus to it. Defaults to true. */
  shouldFocusOnHover?: boolean;
  textValue?: string;
  labelId?: string;
  descriptionId?: string;
  'aria-label'?: string;
  /** 1-based position, for virtualized collections. */
  posInSet?: number;
  setSize?: number;
}

export function useOption(props: AriaOptionProps) {
  const manager = props.selectionManager;
  const isDisabled = Boolean(props.isDisabled) || Boolean(manager?.isDisabled(props.key));
  const selected = props.isSelected ?? manager?.isSelected(props.key);
  const isSelected = selected ?? false;
  const selectionMode = manager?.selectionMode ?? props.selectionMode;
  const item = useSelectableItem({
    key: props.key,
    selectionManager: manager,
    isDisabled,
    onAction: props.onAction ? () => props.onAction!(props.key) : undefined,
    onFocus: () => props.onFocus?.(props.key),
  });
  return {
    optionProps: mergeProps<Record<string, unknown>>(item.itemProps as Record<string, unknown>, {
      id: props.id,
      role: 'option' as const,
      'aria-disabled': isDisabled || undefined,
      'aria-selected': selectionMode === 'none' ? undefined : selected,
      'aria-label': props['aria-label'],
      'aria-labelledby': props.labelId,
      'aria-describedby': props.descriptionId,
      'aria-posinset': props.posInSet,
      'aria-setsize': props.setSize,
      'data-text-value': props.textValue,
      onPointerMove() {
        if (!isDisabled && props.shouldFocusOnHover !== false) props.onFocus?.(props.key);
      },
    }) as JSX.HTMLAttributes<HTMLElement>,
    labelProps: { id: props.labelId },
    descriptionProps: { id: props.descriptionId },
    isSelected,
    isDisabled,
    isFocused: props.isFocused ?? false,
    allowsSelection: item.allowsSelection,
    hasAction: item.hasAction,
  };
}
