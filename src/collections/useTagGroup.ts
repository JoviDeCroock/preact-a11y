/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject, TargetedFocusEvent, TargetedKeyboardEvent } from '../preactTypes';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useField, type AriaFieldProps } from '../forms/useField';
import { useButton } from '../hooks/useButton';
import { useGridListItem, type AriaGridListItemProps } from './useGridList';
import type { CollectionSelectionManager, SelectionBehavior, SelectionMode } from './selection';
import { useCollectionNavigation } from './useCollectionNavigation';
import { pressFocusedItem } from './useSelectableItem';

export interface AriaTagGroupProps extends Omit<AriaFieldProps, 'isRequired'> {
  /** DOM id of the focused tag. */
  focusedKey?: string;
  tagCount: number;
  selectionMode?: SelectionMode;
  selectionBehavior?: SelectionBehavior;
  /**
   * Selection state contract. When provided, the tag group implements React Aria's full selection
   * model (range selection, select all, selection follows focus, ...).
   */
  selectionManager?: CollectionSelectionManager;
  /** DOM ids of selected tags, used by Delete/Backspace when no `selectionManager` is provided. */
  selectedKeys?: Set<string>;
  isDisabled?: boolean;
  escapeKeyBehavior?: 'clearSelection' | 'none';
  /** Whether arrow key focus wraps around. Defaults to true. */
  shouldFocusWrap?: boolean;
  disallowTypeAhead?: boolean;
  disallowEmptySelection?: boolean;
  autoFocus?: boolean | 'first' | 'last';
  onFocusedKeyChange?: (key: string) => void;
  /** Called when the focused tag is removed and no other tag can receive focus. */
  onFocusedKeyClear?: () => void;
  /** Legacy Space handler, used when no `selectionManager` is provided. */
  onSelectionAction?: (key: string) => void;
  /** Legacy Enter handler, used when no `selectionManager` is provided. */
  onAction?: (key: string) => void;
  /** Legacy Escape handler, used when no `selectionManager` is provided. */
  onClearSelection?: () => void;
  /** Called with the DOM ids of the tags to remove (Delete/Backspace). */
  onRemove?: (keys: Set<string>) => void;
}

const tagSelector = '[role="row"][data-tag-key]';

export function useTagGroup(props: AriaTagGroupProps, ref: RefObject<HTMLElement>) {
  const [isFocusWithin, setFocusWithin] = useState(false);
  const { fieldProps, labelProps, descriptionProps, errorMessageProps } = useField({
    ...props,
    labelElementType: 'span',
  });
  const manager = props.selectionManager;
  const getTags = () => Array.from(ref.current?.querySelectorAll<HTMLElement>(tagSelector) ?? []);
  const getTag = (key: string | undefined) =>
    key == null ? undefined : getTags().find((tag) => tag.id === key);

  const navigation = useCollectionNavigation({
    ref,
    getItems: getTags,
    getKey: (tag) => tag.id || undefined,
    focusedKey: props.focusedKey,
    onFocusedKeyChange: props.onFocusedKeyChange,
    onFocusedKeyClear: props.onFocusedKeyClear,
    selectionManager: manager,
    orientation: 'horizontal',
    shouldFocusWrap: props.shouldFocusWrap ?? true,
    selectOnFocus: manager
      ? (props.selectionBehavior ?? manager.selectionBehavior) === 'replace'
      : false,
    disallowEmptySelection: props.disallowEmptySelection,
    escapeKeyBehavior: props.escapeKeyBehavior,
    onClearSelection: props.onClearSelection,
    disallowTypeAhead: props.disallowTypeAhead,
    autoFocus: props.autoFocus,
  });

  // If the last tag is removed while focus is inside the group, keep focus on the group.
  const previousCount = useRef(props.tagCount);
  useEffect(() => {
    if (previousCount.current > 0 && props.tagCount === 0 && isFocusWithin) ref.current?.focus();
    previousCount.current = props.tagCount;
  }, [props.tagCount, isFocusWithin, ref]);

  function removeKeys(key: string): Set<string> {
    if (manager) {
      const selected = manager.selectedKeys;
      return manager.isSelected(key) ? new Set(selected) : new Set([key]);
    }
    return props.selectedKeys?.has(key) ? new Set(props.selectedKeys) : new Set([key]);
  }

  function onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
    const group = ref.current;
    if (props.isDisabled || !group) return;
    const fromGroup = event.target === event.currentTarget;
    const tag = getTag(props.focusedKey);

    if (event.key === 'Tab') {
      // Tags are a single tab stop; Tab visits the focused tag's remove button before leaving.
      const button = tag?.querySelector<HTMLElement>('[data-tag-remove-button]:not([disabled])');
      if (fromGroup && !event.shiftKey && button) {
        event.preventDefault();
        button.focus();
      } else if (!fromGroup && event.shiftKey && event.target === button) {
        event.preventDefault();
        group.focus();
      }
      return;
    }

    if (!fromGroup) {
      // Delete/Backspace on a control inside a tag (e.g. its remove button) removes that tag.
      const owner =
        event.target instanceof Element ? event.target.closest<HTMLElement>(tagSelector) : null;
      if (
        owner &&
        group.contains(owner) &&
        (event.key === 'Delete' || event.key === 'Backspace') &&
        props.onRemove &&
        owner.getAttribute('aria-disabled') !== 'true' &&
        !(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)
      ) {
        event.preventDefault();
        props.onRemove(removeKeys(owner.id));
      }
      return;
    }
    if (navigation.onKeyDown(event)) return;
    const key = props.focusedKey;
    if (!key || !tag || tag.getAttribute('aria-disabled') === 'true') return;

    if ((event.key === 'Delete' || event.key === 'Backspace') && props.onRemove) {
      event.preventDefault();
      props.onRemove(removeKeys(key));
    } else if (event.key === ' ' || event.key === 'Enter') {
      if (pressFocusedItem(tag, event)) return;
      if (manager || event.isComposing) return;
      event.preventDefault();
      if (event.repeat) return;
      if (event.key === ' ') props.onSelectionAction?.(key);
      else props.onAction?.(key);
    }
  }

  return {
    gridProps: {
      ...fieldProps,
      role: props.tagCount ? ('grid' as const) : ('group' as const),
      tabIndex: props.isDisabled ? undefined : 0,
      'aria-activedescendant': props.tagCount ? props.focusedKey : undefined,
      'aria-disabled': props.isDisabled || undefined,
      'aria-multiselectable':
        (manager?.selectionMode ?? props.selectionMode) === 'multiple' || undefined,
      'aria-atomic': 'false',
      'aria-relevant': 'additions',
      'aria-live': isFocusWithin ? 'polite' : 'off',
      onKeyDown,
      onFocus(event) {
        if (!props.isDisabled) navigation.onFocus(event);
      },
      onfocusin() {
        setFocusWithin(true);
      },
      onfocusout(event: TargetedFocusEvent<HTMLElement>) {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setFocusWithin(false);
      },
    } satisfies JSX.HTMLAttributes<HTMLElement>,
    labelProps: { id: labelProps.id },
    descriptionProps,
    errorMessageProps,
  };
}

export interface AriaTagProps extends AriaGridListItemProps {
  label: string;
  allowsRemoving?: boolean;
  onRemove?: () => void;
}

export interface TagAria {
  rowProps: JSX.HTMLAttributes<HTMLDivElement>;
  gridCellProps: JSX.HTMLAttributes<HTMLDivElement>;
  descriptionProps: JSX.HTMLAttributes<HTMLDivElement>;
  removeButtonProps: JSX.ButtonHTMLAttributes<HTMLButtonElement>;
  isSelected: boolean;
  isDisabled: boolean;
  isFocused: boolean;
  allowsRemoving: boolean;
}

export function useTag(props: AriaTagProps): TagAria {
  const item = useGridListItem(props);
  const remove = useButton({
    isDisabled: item.isDisabled || !props.allowsRemoving,
    onPress: props.onRemove,
  });
  return {
    ...item,
    removeButtonProps: {
      ...remove.buttonProps,
      id: `${props.id}-remove`,
      tabIndex: -1,
      'data-tag-remove-button': '',
      'aria-label': `Remove ${props.label}`,
    } as JSX.ButtonHTMLAttributes<HTMLButtonElement>,
    allowsRemoving: props.allowsRemoving ?? false,
  };
}
