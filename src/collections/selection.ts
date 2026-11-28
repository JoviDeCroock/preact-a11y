/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { PointerType } from '../types';

export type SelectionMode = 'none' | 'single' | 'multiple';
export type SelectionBehavior = 'toggle' | 'replace';
export type DisabledBehavior = 'all' | 'selection';

/** Modifier and pointer information for a selection interaction. */
export interface SelectionModifiers {
  pointerType?: PointerType;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
}

/**
 * Consumer-owned selection contract used by the collection hooks. It mirrors the parts of React
 * Stately's `SelectionManager` that keyboard and pointer interactions need.
 */
export interface CollectionSelectionManager {
  readonly selectionMode: SelectionMode;
  readonly selectionBehavior: SelectionBehavior;
  readonly disallowEmptySelection: boolean;
  readonly selectedKeys: ReadonlySet<string>;
  readonly isEmpty: boolean;
  isSelected(key: string): boolean;
  /** Whether the item can be selected. False when selection is off or the item is disabled. */
  canSelectItem(key: string): boolean;
  /** Whether the item is fully disabled (not focusable or actionable). */
  isDisabled(key: string): boolean;
  toggleSelection(key: string): void;
  replaceSelection(key: string): void;
  /** Extends the selection from the anchor key to the given key (Shift+click / Shift+Arrow). */
  extendSelection(toKey: string): void;
  selectAll(): void;
  clearSelection(): void;
  setSelectionBehavior(behavior: SelectionBehavior): void;
}

function isApplePlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform ??
    '';
  return /^Mac|^iPhone|^iPad/i.test(platform);
}

/** Ctrl on Windows/Linux, Cmd on Apple platforms. */
export function isCtrlKeyPressed(event: SelectionModifiers): boolean {
  return isApplePlatform() ? Boolean(event.metaKey) : Boolean(event.ctrlKey);
}

/** Keyboard modifier that toggles a single item without moving the selection (Ctrl, or Alt on Apple). */
export function isNonContiguousSelectionModifier(event: SelectionModifiers): boolean {
  return isApplePlatform() ? Boolean(event.altKey) : Boolean(event.ctrlKey);
}

/** Applies React Aria's press-to-select semantics for one item. */
export function selectItem(
  manager: CollectionSelectionManager,
  key: string,
  event: SelectionModifiers = {},
): void {
  if (event.pointerType === 'keyboard' && isNonContiguousSelectionModifier(event)) {
    manager.toggleSelection(key);
    return;
  }
  if (manager.selectionMode === 'none') return;
  if (manager.selectionMode === 'single') {
    if (manager.isSelected(key) && !manager.disallowEmptySelection) manager.toggleSelection(key);
    else manager.replaceSelection(key);
  } else if (event.shiftKey) {
    manager.extendSelection(key);
  } else if (
    manager.selectionBehavior === 'toggle' ||
    isCtrlKeyPressed(event) ||
    event.pointerType === 'touch' ||
    event.pointerType === 'virtual'
  ) {
    manager.toggleSelection(key);
  } else {
    manager.replaceSelection(key);
  }
}

export interface ItemInteractionModel {
  allowsSelection: boolean;
  allowsActions: boolean;
  /** The action is the primary interaction (single click / tap / Enter). */
  hasPrimaryAction: boolean;
  /** The action is secondary (double click / Enter) because a click selects. */
  hasSecondaryAction: boolean;
  hasAction: boolean;
}

/** Derives whether a press selects or performs an action, matching `useSelectableItem`. */
export function getItemInteractionModel(
  manager: CollectionSelectionManager | undefined,
  key: string,
  options: { isDisabled?: boolean; hasAction?: boolean },
): ItemInteractionModel {
  const isDisabled = Boolean(options.isDisabled) || Boolean(manager?.isDisabled(key));
  const allowsSelection = !isDisabled && Boolean(manager?.canSelectItem(key));
  const allowsActions = Boolean(options.hasAction) && !isDisabled;
  const behavior = manager?.selectionBehavior ?? 'toggle';
  const hasPrimaryAction =
    allowsActions &&
    (behavior === 'replace' ? !allowsSelection : !allowsSelection || Boolean(manager?.isEmpty));
  const hasSecondaryAction = allowsActions && allowsSelection && behavior === 'replace';
  return {
    allowsSelection,
    allowsActions,
    hasPrimaryAction,
    hasSecondaryAction,
    hasAction: hasPrimaryAction || hasSecondaryAction,
  };
}

/** Wraps a manager whose keys are collection keys so hooks can address items by DOM id. */
export function prefixSelectionManager(
  manager: CollectionSelectionManager,
  prefix: string,
): CollectionSelectionManager {
  const toKey = (id: string) => (id.startsWith(prefix) ? id.slice(prefix.length) : id);
  return {
    get selectionMode() {
      return manager.selectionMode;
    },
    get selectionBehavior() {
      return manager.selectionBehavior;
    },
    get disallowEmptySelection() {
      return manager.disallowEmptySelection;
    },
    get selectedKeys() {
      return new Set(Array.from(manager.selectedKeys, (key) => `${prefix}${key}`));
    },
    get isEmpty() {
      return manager.isEmpty;
    },
    isSelected: (id) => manager.isSelected(toKey(id)),
    canSelectItem: (id) => manager.canSelectItem(toKey(id)),
    isDisabled: (id) => manager.isDisabled(toKey(id)),
    toggleSelection: (id) => manager.toggleSelection(toKey(id)),
    replaceSelection: (id) => manager.replaceSelection(toKey(id)),
    extendSelection: (id) => manager.extendSelection(toKey(id)),
    selectAll: () => manager.selectAll(),
    clearSelection: () => manager.clearSelection(),
    setSelectionBehavior: (behavior) => manager.setSelectionBehavior(behavior),
  };
}

export interface CollectionSelectionOptions {
  selectionMode?: SelectionMode;
  selectionBehavior?: SelectionBehavior;
  disallowEmptySelection?: boolean;
  selectedKeys?: Iterable<string>;
  defaultSelectedKeys?: Iterable<string>;
  onSelectionChange?: (keys: Set<string>) => void;
  disabledKeys?: Iterable<string>;
  disabledBehavior?: DisabledBehavior;
  /** Disables selection of every item. */
  isDisabled?: boolean;
  /** Returns every item key in collection order (used for ranges and select all). */
  getKeys: () => string[];
  /** Returns whether an item is disabled through its own props. */
  isItemDisabled?: (key: string) => boolean;
  /** Report selections even when they equal the current selection (e.g. to close a Select). */
  allowDuplicateSelectionEvents?: boolean;
}

function keySet(keys: Iterable<string> | undefined): Set<string> {
  return new Set(keys ?? []);
}

/**
 * Internal selection state used by the unstyled collection components. Returns a
 * `CollectionSelectionManager` bound to controlled or uncontrolled selected keys.
 */
export function useCollectionSelection(
  options: CollectionSelectionOptions,
): CollectionSelectionManager {
  const selectionMode = options.selectionMode ?? 'none';
  const behaviorProp = options.selectionBehavior ?? 'toggle';
  const [uncontrolled, setUncontrolled] = useState(() => keySet(options.defaultSelectedKeys));
  const controlled = options.selectedKeys;
  const selectedKeys = useMemo(
    () => (controlled === undefined ? uncontrolled : keySet(controlled)),
    [controlled, uncontrolled],
  );
  const disabledKeys = useMemo(() => keySet(options.disabledKeys), [options.disabledKeys]);
  // Long press on touch switches a `replace` collection into `toggle` mode until it empties.
  const [behaviorOverride, setBehaviorOverride] = useState<SelectionBehavior | null>(null);
  const selectionBehavior =
    behaviorOverride && (behaviorOverride !== 'toggle' || selectedKeys.size > 0)
      ? behaviorOverride
      : behaviorProp;
  useEffect(() => setBehaviorOverride(null), [behaviorProp]);
  useEffect(() => {
    if (behaviorProp === 'replace' && behaviorOverride === 'toggle' && selectedKeys.size === 0)
      setBehaviorOverride(null);
  }, [behaviorProp, behaviorOverride, selectedKeys.size]);

  const anchor = useRef<{ anchorKey: string | null; currentKey: string | null }>({
    anchorKey: null,
    currentKey: null,
  });
  // Keep the latest values reachable from manager methods invoked after a re-render.
  const latest = useRef({ selectedKeys, options });
  latest.current = { selectedKeys, options };

  const isDisabledForSelection = (key: string) =>
    disabledKeys.has(key) || Boolean(options.isItemDisabled?.(key));

  // Interaction-time check that a key belongs to the collection (render-time checks would race
  // the DOM the keys are read from).
  const exists = (key: string) => options.getKeys().includes(key);

  function commit(next: Set<string>, anchorKey: string | null, currentKey: string | null) {
    anchor.current = { anchorKey, currentKey };
    const previous = latest.current.selectedKeys;
    const unchanged = next.size === previous.size && [...next].every((key) => previous.has(key));
    if (unchanged && !latest.current.options.allowDuplicateSelectionEvents) return;
    if (latest.current.options.selectedKeys === undefined) setUncontrolled(next);
    latest.current.selectedKeys = next;
    latest.current.options.onSelectionChange?.(next);
  }

  const manager: CollectionSelectionManager = {
    selectionMode,
    selectionBehavior,
    disallowEmptySelection: Boolean(options.disallowEmptySelection),
    selectedKeys,
    isEmpty: selectedKeys.size === 0,
    isSelected: (key) => selectedKeys.has(key),
    canSelectItem(key) {
      return selectionMode !== 'none' && !options.isDisabled && !isDisabledForSelection(key);
    },
    isDisabled(key) {
      return (options.disabledBehavior ?? 'all') === 'all' && isDisabledForSelection(key);
    },
    toggleSelection(key) {
      if (selectionMode === 'none' || !manager.canSelectItem(key) || !exists(key)) return;
      const current = latest.current.selectedKeys;
      if (selectionMode === 'single') {
        if (current.has(key)) {
          if (!manager.disallowEmptySelection) commit(new Set(), null, null);
        } else commit(new Set([key]), key, key);
        return;
      }
      const next = new Set(current);
      if (next.has(key)) {
        if (manager.disallowEmptySelection && next.size === 1) return;
        next.delete(key);
      } else next.add(key);
      commit(next, key, key);
    },
    replaceSelection(key) {
      if (selectionMode === 'none') return;
      if (!manager.canSelectItem(key) || !exists(key)) {
        if (!manager.disallowEmptySelection) commit(new Set(), null, null);
        return;
      }
      commit(new Set([key]), key, key);
    },
    extendSelection(toKey) {
      if (selectionMode === 'none') return;
      if (selectionMode === 'single') {
        manager.replaceSelection(toKey);
        return;
      }
      const keys = options.getKeys();
      const indexOf = (key: string | null) => (key == null ? -1 : keys.indexOf(key));
      const range = (from: string, to: string) => {
        const start = indexOf(from);
        const end = indexOf(to);
        if (start < 0 || end < 0) return [to];
        return keys.slice(Math.min(start, end), Math.max(start, end) + 1);
      };
      const current = latest.current.selectedKeys;
      const anchorKey =
        anchor.current.anchorKey != null && indexOf(anchor.current.anchorKey) >= 0
          ? anchor.current.anchorKey
          : toKey;
      const currentKey =
        anchor.current.currentKey != null && indexOf(anchor.current.currentKey) >= 0
          ? anchor.current.currentKey
          : toKey;
      const next = new Set(current);
      for (const key of range(anchorKey, currentKey)) next.delete(key);
      for (const key of range(toKey, anchorKey)) if (manager.canSelectItem(key)) next.add(key);
      commit(next, anchorKey, toKey);
    },
    selectAll() {
      if (selectionMode !== 'multiple') return;
      const next = new Set(options.getKeys().filter((key) => manager.canSelectItem(key)));
      commit(next, anchor.current.anchorKey, anchor.current.currentKey);
    },
    clearSelection() {
      if (manager.disallowEmptySelection || latest.current.selectedKeys.size === 0) return;
      commit(new Set(), null, null);
    },
    setSelectionBehavior(behavior) {
      setBehaviorOverride(behavior);
    },
  };
  return manager;
}
