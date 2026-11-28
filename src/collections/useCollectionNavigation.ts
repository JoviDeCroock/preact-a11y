/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { RefObject, TargetedFocusEvent, TargetedKeyboardEvent } from '../preactTypes';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { useLocale } from '../i18n/I18nProvider';
import {
  isCtrlKeyPressed,
  isNonContiguousSelectionModifier,
  type CollectionSelectionManager,
} from './selection';

export const TYPEAHEAD_DEBOUNCE_WAIT_MS = 1000;

export interface CollectionNavigationOptions {
  ref: RefObject<HTMLElement>;
  /** Every item element in collection order, including disabled ones. */
  getItems: () => HTMLElement[];
  /** The key the hook uses for an item element (also used for `focusedKey`). */
  getKey: (item: HTMLElement) => string | undefined;
  getTextValue?: (item: HTMLElement) => string;
  /** Whether an item cannot receive focus. Defaults to `aria-disabled="true"`. */
  isItemDisabled?: (item: HTMLElement) => boolean;
  focusedKey?: string;
  onFocusedKeyChange?: (key: string) => void;
  /** Called when the focused item disappears and no other item can take focus. */
  onFocusedKeyClear?: () => void;
  selectionManager?: CollectionSelectionManager;
  orientation?: 'horizontal' | 'vertical';
  layout?: 'stack' | 'grid';
  shouldFocusWrap?: boolean;
  selectOnFocus?: boolean;
  disallowSelectAll?: boolean;
  disallowEmptySelection?: boolean;
  escapeKeyBehavior?: 'clearSelection' | 'none';
  /** Legacy escape handler for consumers without a selection manager. */
  onClearSelection?: () => void;
  disallowTypeAhead?: boolean;
  autoFocus?: boolean | 'first' | 'last';
  /** Whether the collection uses aria-activedescendant instead of DOM focus on the container. */
  shouldUseVirtualFocus?: boolean;
}

type KeyEvent = TargetedKeyboardEvent<HTMLElement>;

function defaultIsDisabled(item: HTMLElement) {
  return item.getAttribute('aria-disabled') === 'true';
}

function defaultTextValue(item: HTMLElement) {
  return (item.dataset.textValue ?? item.textContent ?? '').trim();
}

function isScrollable(element: HTMLElement) {
  return element.scrollHeight > element.clientHeight || element.scrollWidth > element.clientWidth;
}

function rect(item: HTMLElement | undefined) {
  return item?.getBoundingClientRect();
}

/**
 * DOM-driven keyboard navigation, typeahead, selection shortcuts and focus recovery shared by the
 * listbox, grid list, tree and tag group hooks. Adapted from React Aria's
 * `useSelectableCollection`, `useTypeSelect` and `ListKeyboardDelegate`.
 */
export function useCollectionNavigation(options: CollectionNavigationOptions) {
  const { direction, locale } = useLocale();
  const collator = useMemo(
    () => new Intl.Collator(locale, { usage: 'search', sensitivity: 'base' }),
    [locale],
  );
  const typeahead = useRef<{
    search: string;
    startKey: string | null;
    timeout?: ReturnType<typeof setTimeout>;
  }>({ search: '', startKey: null });
  const previousKeys = useRef<string[]>([]);
  const latest = useRef(options);
  latest.current = options;

  const isItemDisabled = options.isItemDisabled ?? defaultIsDisabled;
  const getTextValue = options.getTextValue ?? defaultTextValue;
  const orientation = options.orientation ?? 'vertical';
  const layout = options.layout ?? 'stack';
  const manager = options.selectionManager;
  const selectOnFocus = options.selectOnFocus ?? manager?.selectionBehavior === 'replace';

  function items() {
    return options.getItems().filter((item) => !isItemDisabled(item));
  }

  function keyOf(item: HTMLElement | undefined) {
    return item ? options.getKey(item) : undefined;
  }

  function focusKey(key: string | undefined) {
    if (key == null) return;
    options.onFocusedKeyChange?.(key);
    const element = options.getItems().find((item) => options.getKey(item) === key);
    element?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  function navigateToKey(event: KeyEvent | undefined, key: string | undefined) {
    if (key == null) return false;
    focusKey(key);
    if (!manager || !event) return true;
    if (event.shiftKey && manager.selectionMode === 'multiple') manager.extendSelection(key);
    else if (selectOnFocus && !isNonContiguousSelectionModifier(event)) {
      manager.replaceSelection(key);
    }
    return true;
  }

  function currentIndex(list: HTMLElement[]) {
    return list.findIndex((item) => options.getKey(item) === options.focusedKey);
  }

  // Finds the next item (forward or backward in DOM order) that is not in the same visual row
  // (or column), matching ListKeyboardDelegate's grid behavior.
  function findSpatial(list: HTMLElement[], index: number, step: 1 | -1, axis: 'row' | 'column') {
    const origin = rect(list[index]);
    if (!origin) return undefined;
    for (let i = index + step; i >= 0 && i < list.length; i += step) {
      const candidate = rect(list[i])!;
      const skip =
        axis === 'row'
          ? origin.y === candidate.y || origin.x !== candidate.x
          : origin.x === candidate.x || origin.y !== candidate.y;
      if (!skip) return list[i];
    }
    return undefined;
  }

  function pageTarget(list: HTMLElement[], index: number, step: 1 | -1) {
    const container = options.ref.current;
    if (!container || !isScrollable(container) || index < 0) {
      return step > 0 ? list.at(-1) : list[0];
    }
    const horizontal = orientation === 'horizontal';
    const size = horizontal ? container.clientWidth : container.clientHeight;
    const start = rect(list[index])!;
    const origin = horizontal ? start.left : start.top;
    let target = list[index];
    for (let i = index + step; i >= 0 && i < list.length; i += step) {
      const box = rect(list[i])!;
      const position = horizontal ? box.left : box.top;
      if (Math.abs(position - origin) > size) break;
      target = list[i];
    }
    return target === list[index] ? (step > 0 ? list.at(-1) : list[0]) : target;
  }

  function onTypeAhead(event: KeyEvent): boolean {
    if (options.disallowTypeAhead) return false;
    const state = typeahead.current;
    const character = event.key.length === 1 || !/^[A-Z]/i.test(event.key) ? event.key : '';
    if (
      !character ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.isComposing ||
      (state.search.length === 0 && character === ' ')
    ) {
      return false;
    }
    if (state.search === '' || state.search === character) {
      state.search = character;
      state.startKey = options.focusedKey ?? null;
    } else state.search += character;

    const list = items();
    const search = state.search;
    const matches = (item: HTMLElement) => {
      const text = getTextValue(item);
      return text !== '' && collator.compare(text.slice(0, search.length), search) === 0;
    };
    const start = list.findIndex((item) => options.getKey(item) === state.startKey);
    const match = [...list.slice(start + 1), ...list.slice(0, start + 1)].find(matches);
    clearTimeout(state.timeout);
    if (!match) {
      state.search = '';
      state.timeout = undefined;
      return false;
    }
    focusKey(keyOf(match));
    event.preventDefault();
    state.timeout = setTimeout(() => {
      state.search = '';
      state.startKey = null;
    }, TYPEAHEAD_DEBOUNCE_WAIT_MS);
    return true;
  }

  /** Handles a keydown on the collection. Returns true when the event was consumed. */
  function onKeyDown(event: KeyEvent): boolean {
    // A space typed in the middle of a typeahead search continues the search.
    if (event.key === ' ' && typeahead.current.search.length > 0 && !options.disallowTypeAhead) {
      event.preventDefault();
      typeahead.current.search += ' ';
      const search = typeahead.current.search;
      const list = items();
      const match = list.find(
        (item) => collator.compare(getTextValue(item).slice(0, search.length), search) === 0,
      );
      if (match) focusKey(keyOf(match));
      return true;
    }

    const list = items();
    const index = currentIndex(list);
    const hasFocus = index >= 0;
    const rtl = direction === 'rtl';
    const next = (step: 1 | -1, wrap: boolean) => {
      if (!hasFocus) return step > 0 ? list[0] : list.at(-1);
      const candidate = list[index + step];
      if (candidate) return candidate;
      if (wrap && options.shouldFocusWrap) return step > 0 ? list[0] : list.at(-1);
      return undefined;
    };

    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        const step = event.key === 'ArrowDown' ? 1 : -1;
        let target: HTMLElement | undefined;
        if (layout === 'grid' && orientation === 'vertical' && hasFocus) {
          target = findSpatial(list, index, step, 'row');
          if (!target && options.shouldFocusWrap) target = step > 0 ? list[0] : list.at(-1);
        } else target = next(step, true);
        if (!target) return false;
        event.preventDefault();
        return navigateToKey(event, keyOf(target));
      }
      case 'ArrowLeft':
      case 'ArrowRight': {
        if (layout === 'stack' && orientation === 'vertical') return false;
        const forward = (event.key === 'ArrowRight') !== rtl;
        const step = forward ? 1 : -1;
        let target: HTMLElement | undefined;
        if (layout === 'grid' && orientation === 'horizontal' && hasFocus) {
          target = findSpatial(list, index, step, 'column');
          if (!target && options.shouldFocusWrap) target = step > 0 ? list[0] : list.at(-1);
        } else target = hasFocus ? next(step, true) : list[0];
        if (!target) return false;
        event.preventDefault();
        return navigateToKey(event, keyOf(target));
      }
      case 'Home':
      case 'End': {
        if (!hasFocus && event.shiftKey) return false;
        const target = event.key === 'Home' ? list[0] : list.at(-1);
        const key = keyOf(target);
        if (key == null) return false;
        event.preventDefault();
        focusKey(key);
        if (manager) {
          if (isCtrlKeyPressed(event) && event.shiftKey && manager.selectionMode === 'multiple') {
            manager.extendSelection(key);
          } else if (selectOnFocus) manager.replaceSelection(key);
        }
        return true;
      }
      case 'PageDown':
      case 'PageUp': {
        if (!hasFocus) return false;
        const target = pageTarget(list, index, event.key === 'PageDown' ? 1 : -1);
        if (!target) return false;
        event.preventDefault();
        return navigateToKey(event, keyOf(target));
      }
      case 'Escape': {
        if (options.escapeKeyBehavior === 'none') return false;
        if (manager) {
          if (options.disallowEmptySelection || manager.disallowEmptySelection) return false;
          if (manager.selectedKeys.size === 0) return false;
          event.preventDefault();
          event.stopPropagation();
          manager.clearSelection();
          return true;
        }
        if (!options.onClearSelection) return false;
        options.onClearSelection();
        return true;
      }
    }

    if (
      (event.key === 'a' || event.key === 'A') &&
      isCtrlKeyPressed(event) &&
      !event.altKey &&
      manager
    ) {
      if (manager.selectionMode !== 'multiple' || options.disallowSelectAll) return false;
      event.preventDefault();
      manager.selectAll();
      return true;
    }

    return onTypeAhead(event);
  }

  /** Moves focus to an initial item when the collection itself receives focus. */
  function onFocus(event: TargetedFocusEvent<HTMLElement>) {
    if (event.target !== event.currentTarget) return;
    const list = items();
    if (options.focusedKey != null && currentIndex(list) >= 0) return;
    const related = event.relatedTarget as Node | null;
    const fromAfter =
      related != null &&
      Boolean(event.currentTarget.compareDocumentPosition(related) & 4) &&
      !event.currentTarget.contains(related);
    const selected = manager
      ? list.filter((item) => {
          const key = options.getKey(item);
          return key != null && manager.isSelected(key);
        })
      : [];
    const preferLast = fromAfter || options.autoFocus === 'last';
    const target = preferLast ? (selected.at(-1) ?? list.at(-1)) : (selected[0] ?? list[0]);
    const key = keyOf(target);
    if (key == null) return;
    focusKey(key);
    if (manager && selectOnFocus && !manager.isSelected(key)) manager.replaceSelection(key);
  }

  // Focus the collection on mount when requested.
  useEffect(() => {
    if (options.autoFocus) options.ref.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep focus on a sensible item when the focused item is removed from the collection.
  const lastFocused = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const current = latest.current;
    const container = current.ref.current;
    // Removing the focused element (e.g. a tag's remove button) drops focus to the body; keep it
    // in the collection instead.
    const activeElement = typeof document === 'undefined' ? null : document.activeElement;
    if (
      container &&
      lastFocused.current &&
      !lastFocused.current.isConnected &&
      (activeElement == null || activeElement === document.body)
    ) {
      container.focus();
    }
    if (container && activeElement && container.contains(activeElement)) {
      lastFocused.current = activeElement;
    }
    const all = current.getItems();
    const keys = all.map((item) => current.getKey(item)).filter((key): key is string => !!key);
    const focused = current.focusedKey;
    const previous = previousKeys.current;
    previousKeys.current = keys;
    if (focused == null || keys.includes(focused)) return;
    const oldIndex = previous.indexOf(focused);
    if (oldIndex < 0) return;
    const enabled = all.filter((item) => !(current.isItemDisabled ?? defaultIsDisabled)(item));
    const enabledKeys = new Set(enabled.map((item) => current.getKey(item)));
    const diff = previous.length - keys.length;
    let index = Math.min(diff > 1 ? Math.max(oldIndex - diff + 1, 0) : oldIndex, keys.length - 1);
    let replacement: string | undefined;
    let reverse = false;
    while (index >= 0) {
      if (enabledKeys.has(keys[index])) {
        replacement = keys[index];
        break;
      }
      if (index < keys.length - 1 && !reverse) index++;
      else {
        reverse = true;
        if (index > oldIndex) index = oldIndex;
        index--;
      }
    }
    if (replacement != null) current.onFocusedKeyChange?.(replacement);
    else {
      current.onFocusedKeyClear?.();
      if (container && container.contains(document.activeElement)) container.focus();
    }
  });

  // Track the focused descendant so focus can be recovered when it is removed from the DOM.
  useEffect(() => {
    const container = options.ref.current;
    if (!container) return;
    const onFocusIn = (event: FocusEvent) => {
      lastFocused.current = event.target as Element;
    };
    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget as Node | null;
      const target = event.target as Element;
      if (next && !container.contains(next)) lastFocused.current = null;
      else if (!next) {
        // Blurring to the page (not removal of the focused element) forgets the element.
        queueMicrotask(() => {
          if (target.isConnected && lastFocused.current === target) lastFocused.current = null;
        });
      }
    };
    container.addEventListener('focusin', onFocusIn);
    container.addEventListener('focusout', onFocusOut);
    return () => {
      container.removeEventListener('focusin', onFocusIn);
      container.removeEventListener('focusout', onFocusOut);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options.ref.current]);

  useEffect(() => () => clearTimeout(typeahead.current.timeout), []);

  return { onKeyDown, onFocus, focusKey, getEnabledItems: items };
}
