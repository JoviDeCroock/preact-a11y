/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { RefObject } from '../preactTypes';

export type CollectionKey = string | number;
export type Orientation = 'horizontal' | 'vertical';
export type Direction = 'ltr' | 'rtl';

export interface CollectionNode<T = unknown> {
  key: CollectionKey;
  type?: string;
  textValue?: string;
  value?: T | null;
  props?: { isDisabled?: boolean; disabledBehavior?: 'all' | 'selection' };
}

export interface CollectionLike<T = unknown> extends Iterable<CollectionNode<T>> {
  getItem(key: CollectionKey): CollectionNode<T> | undefined;
  getKeyAfter(key: CollectionKey): CollectionKey | null;
  getKeyBefore(key: CollectionKey): CollectionKey | null;
  getFirstKey(): CollectionKey | null;
  getLastKey(): CollectionKey | null;
}

export interface ListKeyboardDelegateOptions<T> {
  collection: CollectionLike<T>;
  ref: RefObject<HTMLElement>;
  collator?: Intl.Collator;
  layout?: 'stack' | 'grid';
  orientation?: Orientation;
  direction?: Direction;
  disabledKeys?: Set<CollectionKey>;
  disabledBehavior?: 'all' | 'selection';
}

function itemElement(ref: RefObject<HTMLElement>, key: CollectionKey) {
  return [...(ref.current?.querySelectorAll<HTMLElement>('[data-key]') ?? [])].find(
    (element) => element.dataset.key === String(key),
  );
}

/** DOM-aware keyboard navigation for stack and grid collections. */
export class ListKeyboardDelegate<T = unknown> {
  private collection: CollectionLike<T>;
  private ref: RefObject<HTMLElement>;
  private collator?: Intl.Collator;
  private layout: 'stack' | 'grid';
  private orientation: Orientation;
  private direction: Direction;
  private disabledKeys: Set<CollectionKey>;
  private disabledBehavior: 'all' | 'selection';

  constructor(options: ListKeyboardDelegateOptions<T>);
  constructor(
    collection: CollectionLike<T>,
    disabledKeys: Set<CollectionKey>,
    ref: RefObject<HTMLElement>,
    collator?: Intl.Collator,
  );
  constructor(
    optionsOrCollection: ListKeyboardDelegateOptions<T> | CollectionLike<T>,
    disabledKeys = new Set<CollectionKey>(),
    ref?: RefObject<HTMLElement>,
    collator?: Intl.Collator,
  ) {
    if ('collection' in optionsOrCollection) {
      const options = optionsOrCollection;
      this.collection = options.collection;
      this.ref = options.ref;
      this.collator = options.collator;
      this.layout = options.layout ?? 'stack';
      this.orientation = options.orientation ?? 'vertical';
      this.direction = options.direction ?? 'ltr';
      this.disabledKeys = options.disabledKeys ?? new Set();
      this.disabledBehavior = options.disabledBehavior ?? 'all';
    } else {
      this.collection = optionsOrCollection;
      this.ref = ref!;
      this.collator = collator;
      this.layout = 'stack';
      this.orientation = 'vertical';
      this.direction = 'ltr';
      this.disabledKeys = disabledKeys;
      this.disabledBehavior = 'all';
    }
  }

  private isDisabled(key: CollectionKey) {
    const item = this.collection.getItem(key);
    return (
      this.disabledBehavior === 'all' &&
      (this.disabledKeys.has(key) || item?.props?.isDisabled === true) &&
      item?.props?.disabledBehavior !== 'selection'
    );
  }

  private find(
    key: CollectionKey | null,
    next: (key: CollectionKey) => CollectionKey | null,
    includeDisabled = false,
  ): CollectionKey | null {
    let current = key;
    while (current != null) {
      const item = this.collection.getItem(current);
      if (item?.type !== 'section' && (includeDisabled || !this.isDisabled(current)))
        return current;
      current = next(current);
    }
    return null;
  }

  getNextKey(key: CollectionKey, options: { includeDisabled?: boolean } = {}) {
    return this.find(
      this.collection.getKeyAfter(key),
      (current) => this.collection.getKeyAfter(current),
      options.includeDisabled,
    );
  }

  getPreviousKey(key: CollectionKey, options: { includeDisabled?: boolean } = {}) {
    return this.find(
      this.collection.getKeyBefore(key),
      (current) => this.collection.getKeyBefore(current),
      options.includeDisabled,
    );
  }

  private spatialKey(key: CollectionKey, axis: 'x' | 'y', direction: -1 | 1) {
    const current = itemElement(this.ref, key)?.getBoundingClientRect();
    if (!current) return direction > 0 ? this.getNextKey(key) : this.getPreviousKey(key);
    const crossAxis = axis === 'x' ? 'y' : 'x';
    const currentCenter = current[axis] + current[axis === 'x' ? 'width' : 'height'] / 2;
    const currentCross = current[crossAxis] + current[crossAxis === 'x' ? 'width' : 'height'] / 2;
    let best: { key: CollectionKey; distance: number; crossDistance: number } | undefined;
    for (const item of this.collection) {
      if (item.type === 'section' || this.isDisabled(item.key) || item.key === key) continue;
      const rect = itemElement(this.ref, item.key)?.getBoundingClientRect();
      if (!rect) continue;
      const center = rect[axis] + rect[axis === 'x' ? 'width' : 'height'] / 2;
      const distance = (center - currentCenter) * direction;
      if (distance <= 0) continue;
      const cross = rect[crossAxis] + rect[crossAxis === 'x' ? 'width' : 'height'] / 2;
      const candidate = { key: item.key, distance, crossDistance: Math.abs(cross - currentCross) };
      if (
        !best ||
        candidate.crossDistance < best.crossDistance ||
        (candidate.crossDistance === best.crossDistance && candidate.distance < best.distance)
      ) {
        best = candidate;
      }
    }
    return best?.key ?? null;
  }

  getKeyBelow(key: CollectionKey, options: { includeDisabled?: boolean } = {}) {
    if (options.includeDisabled || this.layout === 'stack') return this.getNextKey(key, options);
    return this.spatialKey(key, 'y', 1);
  }

  getKeyAbove(key: CollectionKey, options: { includeDisabled?: boolean } = {}) {
    if (options.includeDisabled || this.layout === 'stack')
      return this.getPreviousKey(key, options);
    return this.spatialKey(key, 'y', -1);
  }

  getKeyRightOf(key: CollectionKey, options: { includeDisabled?: boolean } = {}) {
    if (this.layout === 'stack' && this.orientation === 'vertical') return null;
    if (options.includeDisabled || this.layout === 'stack')
      return this.direction === 'rtl'
        ? this.getPreviousKey(key, options)
        : this.getNextKey(key, options);
    return this.spatialKey(key, 'x', this.direction === 'rtl' ? -1 : 1);
  }

  getKeyLeftOf(key: CollectionKey, options: { includeDisabled?: boolean } = {}) {
    if (this.layout === 'stack' && this.orientation === 'vertical') return null;
    if (options.includeDisabled || this.layout === 'stack')
      return this.direction === 'rtl'
        ? this.getNextKey(key, options)
        : this.getPreviousKey(key, options);
    return this.spatialKey(key, 'x', this.direction === 'rtl' ? 1 : -1);
  }

  getFirstKey() {
    return this.find(this.collection.getFirstKey(), (key) => this.collection.getKeyAfter(key));
  }

  getLastKey() {
    return this.find(this.collection.getLastKey(), (key) => this.collection.getKeyBefore(key));
  }

  getKeyPageAbove(key: CollectionKey) {
    const container = this.ref.current;
    const current = itemElement(this.ref, key)?.getBoundingClientRect();
    if (!container || !current) return this.getFirstKey();
    const boundary =
      this.orientation === 'horizontal'
        ? current.left - container.clientWidth
        : current.top - container.clientHeight;
    let result: CollectionKey = key;
    let candidate = this.getKeyAbove(result);
    while (candidate != null) {
      const rect = itemElement(this.ref, candidate)?.getBoundingClientRect();
      if (!rect || (this.orientation === 'horizontal' ? rect.left : rect.top) < boundary) break;
      result = candidate;
      candidate = this.getKeyAbove(result);
    }
    return result === key ? (this.getFirstKey() ?? key) : result;
  }

  getKeyPageBelow(key: CollectionKey) {
    const container = this.ref.current;
    const current = itemElement(this.ref, key)?.getBoundingClientRect();
    if (!container || !current) return this.getLastKey();
    const boundary =
      this.orientation === 'horizontal'
        ? current.right + container.clientWidth
        : current.bottom + container.clientHeight;
    let result: CollectionKey = key;
    let candidate = this.getKeyBelow(result);
    while (candidate != null) {
      const rect = itemElement(this.ref, candidate)?.getBoundingClientRect();
      if (!rect || (this.orientation === 'horizontal' ? rect.right : rect.bottom) > boundary) break;
      result = candidate;
      candidate = this.getKeyBelow(result);
    }
    return result === key ? (this.getLastKey() ?? key) : result;
  }

  getKeyForSearch(search: string, fromKey?: CollectionKey) {
    if (!this.collator || !search) return null;
    let key = fromKey ? this.getNextKey(fromKey) : this.getFirstKey();
    while (key != null) {
      const text = this.collection.getItem(key)?.textValue ?? '';
      if (this.collator.compare(text.slice(0, search.length), search) === 0) return key;
      key = this.getNextKey(key);
    }
    return null;
  }
}

export interface DropTarget {
  type: 'root' | 'item';
  key?: CollectionKey;
  dropPosition?: 'before' | 'on' | 'after';
}

export interface ListDropTargetDelegateOptions {
  layout?: 'stack' | 'grid';
  orientation?: Orientation;
  direction?: Direction;
}

/** Maps pointer coordinates to on/before/after targets in a DOM-backed list or grid. */
export class ListDropTargetDelegate {
  private collection: Iterable<CollectionNode>;
  private ref: RefObject<HTMLElement>;
  private layout: 'stack' | 'grid';
  private orientation: Orientation;
  private direction: Direction;

  constructor(
    collection: Iterable<CollectionNode>,
    ref: RefObject<HTMLElement>,
    options: ListDropTargetDelegateOptions = {},
  ) {
    this.collection = collection;
    this.ref = ref;
    this.layout = options.layout ?? 'stack';
    this.orientation = options.orientation ?? 'vertical';
    this.direction = options.direction ?? 'ltr';
  }

  private primaryStart(rect: DOMRect) {
    return this.orientation === 'horizontal' ? rect.left : rect.top;
  }

  private primaryEnd(rect: DOMRect) {
    return this.orientation === 'horizontal' ? rect.right : rect.bottom;
  }

  private secondaryStart(rect: DOMRect) {
    return this.orientation === 'horizontal' ? rect.top : rect.left;
  }

  private secondaryEnd(rect: DOMRect) {
    return this.orientation === 'horizontal' ? rect.bottom : rect.right;
  }

  private flowStart(rect: DOMRect) {
    return this.layout === 'stack' ? this.primaryStart(rect) : this.secondaryStart(rect);
  }

  private flowEnd(rect: DOMRect) {
    return this.layout === 'stack' ? this.primaryEnd(rect) : this.secondaryEnd(rect);
  }

  /**
   * Resolves the drop target under a point. `x` and `y` are viewport coordinates, matching the
   * coordinates reported by drop events.
   */
  getDropTargetFromPoint(
    x: number,
    y: number,
    isValidDropTarget: (target: DropTarget) => boolean,
  ): DropTarget {
    const root = this.ref.current;
    if (!root) return { type: 'root' };
    const items = [...this.collection].filter((item) => item.type == null || item.type === 'item');
    if (!items.length) return { type: 'root' };

    const collectionId = root.dataset.collection;
    const elements = new Map<string, HTMLElement>();
    for (const element of root.querySelectorAll<HTMLElement>(
      collectionId ? `[data-collection="${cssEscape(collectionId)}"]` : '[data-key]',
    )) {
      if (element.dataset.key != null) elements.set(element.dataset.key, element);
    }

    const primary = this.orientation === 'horizontal' ? x : y;
    const secondary = this.orientation === 'horizontal' ? y : x;
    const flow = this.layout === 'stack' ? primary : secondary;
    const isPrimaryRTL = this.orientation === 'horizontal' && this.direction === 'rtl';
    const isSecondaryRTL =
      this.layout === 'grid' && this.orientation === 'vertical' && this.direction === 'rtl';
    const isFlowRTL = this.layout === 'stack' ? isPrimaryRTL : isSecondaryRTL;
    const before = isFlowRTL ? 'after' : 'before';
    const after = isFlowRTL ? 'before' : 'after';

    // Binary search over the items in layout order. Positions are validated in logical terms
    // (before/after the item in the collection) and then mapped to the visual side for RTL.
    let low = 0;
    let high = items.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      const item = items[mid]!;
      const element = elements.get(String(item.key));
      if (!element) break;
      const rect = element.getBoundingClientRect();
      // Whether the item lies before the point in layout order, or null when the point is on it.
      let isGreater: boolean | null = null;
      if (primary < this.primaryStart(rect)) isGreater = isPrimaryRTL;
      else if (primary > this.primaryEnd(rect)) isGreater = !isPrimaryRTL;
      else if (secondary < this.secondaryStart(rect)) isGreater = isSecondaryRTL;
      else if (secondary > this.secondaryEnd(rect)) isGreater = !isSecondaryRTL;
      if (isGreater === true) low = mid + 1;
      else if (isGreater === false) high = mid;
      else {
        const target: DropTarget = { type: 'item', key: item.key, dropPosition: 'on' };
        const isValid = (dropPosition: 'before' | 'after') =>
          isValidDropTarget({ ...target, dropPosition } as DropTarget);
        if (isValidDropTarget(target)) {
          // Dropping on the item is accepted; use before/after within 5px of its edges.
          if (flow <= this.flowStart(rect) + 5 && isValid(before)) {
            return { ...target, dropPosition: before } as DropTarget;
          }
          if (flow >= this.flowEnd(rect) - 5 && isValid(after)) {
            return { ...target, dropPosition: after } as DropTarget;
          }
        } else {
          // Otherwise pick the side of the item the point is closest to.
          const midpoint = this.flowStart(rect) + (this.flowEnd(rect) - this.flowStart(rect)) / 2;
          if (flow <= midpoint && isValid(before)) {
            return { ...target, dropPosition: before } as DropTarget;
          }
          if (flow >= midpoint && isValid(after)) {
            return { ...target, dropPosition: after } as DropTarget;
          }
        }
        return target;
      }
    }

    // The point is between or outside the items: drop next to the nearest one.
    const item = items[Math.min(low, items.length - 1)]!;
    const rect = elements.get(String(item.key))?.getBoundingClientRect();
    const isBefore =
      rect &&
      (primary < this.primaryStart(rect) ||
        Math.abs(flow - this.flowStart(rect)) < Math.abs(flow - this.flowEnd(rect)));
    return {
      type: 'item',
      key: item.key,
      dropPosition: isBefore ? before : after,
    } as DropTarget;
  }
}

function cssEscape(value: string) {
  return typeof CSS !== 'undefined' && CSS.escape
    ? CSS.escape(value)
    : value.replace(/["\\]/g, '\\$&');
}
