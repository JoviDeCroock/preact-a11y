/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject, TargetedKeyboardEvent } from '../preactTypes';
import { useRef } from 'preact/hooks';
import {
  useMenuTrigger,
  type MenuFocusStrategy,
  type MenuTriggerAria,
} from '../menu/useMenuTrigger';

export interface SelectItemData {
  key: string;
  textValue: string;
  isDisabled?: boolean;
}

export interface AriaSelectProps {
  isOpen: boolean;
  isDisabled?: boolean;
  isRequired?: boolean;
  isInvalid?: boolean;
  triggerId: string;
  listBoxId: string;
  labelId?: string;
  valueId?: string;
  descriptionId?: string;
  errorMessageId?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  /** Selection mode. Typeahead and arrow-key selection on the closed trigger are single only. */
  selectionMode?: 'single' | 'multiple';
  /**
   * The collection items. When provided with `onSelectionChange`, typing on the closed trigger
   * selects the matching item and ArrowLeft/ArrowRight select the previous/next item.
   */
  items?: SelectItemData[];
  selectedKey?: string | null;
  onSelectionChange?: (key: string) => void;
  /** The trigger element; clicking the label focuses it. */
  triggerRef?: RefObject<HTMLElement>;
  focusStrategy?: MenuFocusStrategy | null;
  onOpenChange: (isOpen: boolean, focusStrategy?: MenuFocusStrategy) => void;
}

const TYPEAHEAD_TIMEOUT = 1000;

function joinIds(...ids: Array<string | null | undefined | false>) {
  return ids.filter(Boolean).join(' ') || undefined;
}

export interface SelectAria {
  labelProps: JSX.HTMLAttributes<HTMLElement>;
  triggerProps: MenuTriggerAria['menuTriggerProps'];
  valueProps: JSX.HTMLAttributes<HTMLElement>;
  menuProps: {
    id?: string;
    'aria-labelledby'?: string;
    autoFocus: MenuTriggerAria['menuProps']['autoFocus'];
  };
  descriptionProps: JSX.HTMLAttributes<HTMLElement>;
  errorMessageProps: JSX.HTMLAttributes<HTMLElement>;
}

export function useSelect(props: AriaSelectProps): SelectAria {
  const search = useRef('');
  const lastTypeTime = useRef(0);
  const isSingle = (props.selectionMode ?? 'single') === 'single';
  const { menuTriggerProps, menuProps } = useMenuTrigger({
    isOpen: props.isOpen,
    isDisabled: props.isDisabled,
    triggerId: props.triggerId,
    menuId: props.listBoxId,
    type: 'listbox',
    focusStrategy: props.focusStrategy,
    onOpenChange: props.onOpenChange,
  });

  const enabledItems = () => (props.items ?? []).filter((item) => !item.isDisabled);

  function selectAdjacent(delta: 1 | -1) {
    const items = enabledItems();
    if (!items.length) return;
    const index = items.findIndex((item) => item.key === props.selectedKey);
    const next = index < 0 ? items[0] : items[index + delta];
    if (next && next.key !== props.selectedKey) props.onSelectionChange?.(next.key);
  }

  function typeSelect(event: TargetedKeyboardEvent<HTMLButtonElement>) {
    const now = performance.now();
    const isContinuing = now - lastTypeTime.current <= TYPEAHEAD_TIMEOUT && search.current !== '';
    if (event.key === ' ' && !isContinuing) return false;
    search.current = isContinuing ? search.current + event.key : event.key;
    lastTypeTime.current = now;
    const items = enabledItems();
    const current = items.findIndex((item) => item.key === props.selectedKey);
    const start = search.current.length > 1 ? Math.max(0, current) : current + 1;
    const ordered = [...items.slice(start), ...items.slice(0, start)];
    const query = search.current.toLocaleLowerCase();
    const match = ordered.find((item) => item.textValue.toLocaleLowerCase().startsWith(query));
    if (match && match.key !== props.selectedKey) props.onSelectionChange?.(match.key);
    return true;
  }

  const labelledBy = props['aria-labelledby'] ?? props.labelId;
  const hasCollectionKeys = isSingle && !!props.items && !!props.onSelectionChange;

  return {
    labelProps: {
      id: props.labelId,
      onClick() {
        if (!props.isDisabled) props.triggerRef?.current?.focus();
      },
    } satisfies JSX.HTMLAttributes<HTMLElement>,
    triggerProps: {
      ...menuTriggerProps,
      'aria-label': props['aria-label'],
      'aria-required': props.isRequired || undefined,
      'aria-labelledby': joinIds(
        props.valueId,
        labelledBy,
        props['aria-label'] && !labelledBy && props.triggerId,
      ),
      'aria-describedby': joinIds(
        props['aria-describedby'],
        props.descriptionId,
        props.isInvalid && props.errorMessageId,
        menuTriggerProps['aria-describedby'],
      ),
      onKeyDown(event: TargetedKeyboardEvent<HTMLButtonElement>) {
        if (props.isDisabled) return;
        if (
          hasCollectionKeys &&
          !props.isOpen &&
          event.key.length === 1 &&
          !event.altKey &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.isComposing &&
          typeSelect(event)
        ) {
          event.preventDefault();
          return;
        }
        if (
          hasCollectionKeys &&
          !props.isOpen &&
          (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
        ) {
          event.preventDefault();
          selectAdjacent(event.key === 'ArrowLeft' ? -1 : 1);
          return;
        }
        menuTriggerProps.onKeyDown(event);
      },
    } satisfies JSX.ButtonHTMLAttributes<HTMLButtonElement>,
    valueProps: {
      id: props.valueId,
    } satisfies JSX.HTMLAttributes<HTMLElement>,
    menuProps: {
      id: props.listBoxId,
      'aria-labelledby': joinIds(labelledBy, props['aria-label'] && !labelledBy && props.triggerId),
      autoFocus: menuProps.autoFocus,
    },
    descriptionProps: { id: props.descriptionId } satisfies JSX.HTMLAttributes<HTMLElement>,
    errorMessageProps: { id: props.errorMessageId } satisfies JSX.HTMLAttributes<HTMLElement>,
  };
}
