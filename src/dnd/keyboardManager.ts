/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { useEffect, useState } from 'preact/hooks';
import type { LocalizedStringFormatter } from '../i18n/localizedStrings';
import { ariaHideOutside } from '../overlays/ariaHideOutside';
import type { RefObject } from '../preactTypes';
import { dragItemsToDropItems, getDragTypes } from './dataTransfer';
import type { DndStringKey } from './intlStrings';
import { announce, getAnnouncerElement } from './liveAnnouncer';
import { isVirtualClick, isVirtualPointerEvent, type DragModality } from './modality';
import { DragTypes, type DragItem, type DropItem, type DropOperation } from './types';

/** A drop target that participates in keyboard and screen reader drag sessions. */
export interface KeyboardDropTarget {
  ref: RefObject<HTMLElement>;
  activateButtonRef?: RefObject<HTMLElement>;
  /** Identifies collection drop positions for keyboard-delegate navigation. */
  collection?: { state: object; target: { type: string; key?: unknown; dropPosition?: string } };
  focus(): void;
  getOperation(types: DragTypes, allowedOperations: DropOperation[]): DropOperation;
  enter(x: number, y: number): void;
  exit(x: number, y: number): void;
  drop(items: DropItem[], operation: DropOperation, x: number, y: number): void;
  activate?(x: number, y: number): void;
  /** Handles navigation keys; returns true when the key was consumed. */
  onKeyDown?(event: KeyboardEvent): boolean;
}

export interface KeyboardDragSource {
  element: HTMLElement;
  items: DragItem[];
  allowedOperations: DropOperation[];
  modality: DragModality;
  formatter: LocalizedStringFormatter<DndStringKey>;
  finish(operation: DropOperation, x: number, y: number): void;
}

const targets = new Set<KeyboardDropTarget>();
const subscribers = new Set<() => void>();
let session: DragSession | undefined;

const CANCELED_EVENTS = [
  'pointermove',
  'pointerenter',
  'pointerleave',
  'pointerover',
  'pointerout',
  'pointerup',
  'mousedown',
  'mousemove',
  'mouseenter',
  'mouseleave',
  'mouseover',
  'mouseout',
  'mouseup',
  'touchstart',
  'touchmove',
  'touchend',
  'focus',
  'blur',
];
// Default actions of these must not be prevented, or the browser will not fire click.
const CLICK_EVENTS = /* @__PURE__ */ new Set(['pointerup', 'mouseup', 'touchend']);
const HIDDEN_SELECTOR = '[aria-hidden="true"], [inert]';

const START_MESSAGES: Record<DragModality, DndStringKey> = {
  keyboard: 'dragStartedKeyboard',
  touch: 'dragStartedTouch',
  virtual: 'dragStartedVirtual',
};

function notify() {
  for (const subscriber of subscribers) subscriber();
}

function center(element: Element | null | undefined) {
  const rect = element?.getBoundingClientRect();
  return rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : { x: 0, y: 0 };
}

function isHidden(element: Element) {
  return !!element.closest(HIDDEN_SELECTOR);
}

/** Drop indicators derive aria-hidden from the session itself, so only ancestors count. */
function isTargetHidden(element: Element) {
  if (element.hasAttribute('data-preact-a11y-drop-indicator')) {
    return !!element.parentElement?.closest(HIDDEN_SELECTOR) || element.hasAttribute('inert');
  }
  return isHidden(element);
}

class DragSession {
  readonly source: KeyboardDragSource;
  readonly types: DragTypes;
  valid: KeyboardDropTarget[] = [];
  current: KeyboardDropTarget | null = null;
  private restoreHidden: (() => void) | undefined;
  private observer: MutationObserver | undefined;
  private pressed = new Set<string>();
  private virtualPointer = false;
  private active = false;

  constructor(source: KeyboardDragSource) {
    this.source = source;
    this.types = new DragTypes(getDragTypes(source.items));
    this.onKeyDown = this.onKeyDown.bind(this);
    this.onKeyUp = this.onKeyUp.bind(this);
    this.onFocusIn = this.onFocusIn.bind(this);
    this.onFocusOut = this.onFocusOut.bind(this);
    this.onClick = this.onClick.bind(this);
    this.onPointerDown = this.onPointerDown.bind(this);
    this.cancelEvent = this.cancelEvent.bind(this);
  }

  setup() {
    this.active = true;
    document.addEventListener('keydown', this.onKeyDown, true);
    document.addEventListener('keyup', this.onKeyUp, true);
    document.addEventListener('focusin', this.onFocusIn, true);
    document.addEventListener('focusout', this.onFocusOut, true);
    document.addEventListener('click', this.onClick, true);
    document.addEventListener('pointerdown', this.onPointerDown, true);
    for (const type of CANCELED_EVENTS) document.addEventListener(type, this.cancelEvent, true);
    if (typeof MutationObserver !== 'undefined') {
      this.observer = new MutationObserver(() => this.update());
    }
    this.update();
    announce(this.source.formatter.format(START_MESSAGES[this.source.modality]));
  }

  teardown() {
    this.active = false;
    document.removeEventListener('keydown', this.onKeyDown, true);
    document.removeEventListener('keyup', this.onKeyUp, true);
    document.removeEventListener('focusin', this.onFocusIn, true);
    document.removeEventListener('focusout', this.onFocusOut, true);
    document.removeEventListener('click', this.onClick, true);
    document.removeEventListener('pointerdown', this.onPointerDown, true);
    for (const type of CANCELED_EVENTS) document.removeEventListener(type, this.cancelEvent, true);
    this.observer?.disconnect();
    this.restoreHidden?.();
    this.restoreHidden = undefined;
  }

  /** Recomputes valid targets and hides everything else from assistive technology. */
  update() {
    if (!this.active) return;
    this.observer?.disconnect();
    this.restoreHidden?.();
    this.restoreHidden = undefined;

    const { allowedOperations, element } = this.source;
    const valid = [...targets].filter((target) => {
      const node = target.ref.current;
      return (
        !!node?.isConnected &&
        !isTargetHidden(node) &&
        target.getOperation(this.types, allowedOperations) !== 'cancel'
      );
    });
    // Navigate in document order, visiting nested targets (e.g. collection items) before the
    // target that contains them, independent of the order in which effects registered them.
    valid.sort((left, right) => {
      const a = left.ref.current!;
      const b = right.ref.current!;
      if (a.contains(b)) return 1;
      if (b.contains(a)) return -1;
      return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });
    // Start navigation at the drop target that contains the drag source (e.g. its own list).
    const ancestor = valid.findIndex(
      (target) => target.ref.current !== element && target.ref.current!.contains(element),
    );
    this.valid = ancestor > 0 ? [...valid.slice(ancestor), ...valid.slice(0, ancestor)] : valid;

    if (this.current && !this.valid.includes(this.current)) {
      this.setCurrent(this.valid[0] ?? null);
    }

    const visible: Element[] = [element];
    const announcer = getAnnouncerElement();
    if (announcer) visible.push(announcer);
    for (const target of this.valid) {
      visible.push(target.ref.current!);
      const button = target.activateButtonRef?.current;
      if (button) visible.push(button);
    }
    this.restoreHidden = ariaHideOutside(visible);
    this.observer?.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-hidden', 'inert'],
    });
  }

  private activateButton() {
    return this.current?.activateButtonRef?.current ?? null;
  }

  private findTarget(node: Element) {
    const exact = this.valid.find((target) => target.ref.current === node);
    if (exact) return exact;
    const containing = this.valid.filter((target) => target.ref.current?.contains(node));
    // Prefer the innermost containing target (e.g. an item rather than its collection).
    return (
      containing.find((target) =>
        containing.every(
          (other) => other === target || !target.ref.current!.contains(other.ref.current!),
        ),
      ) ?? null
    );
  }

  private cancelEvent(event: Event) {
    const target = event.target;
    if (
      (event.type === 'focus' ||
        event.type === 'blur' ||
        event.type === 'focusin' ||
        event.type === 'focusout') &&
      (target === this.source.element || target === this.activateButton())
    ) {
      return;
    }
    if (!CLICK_EVENTS.has(event.type)) event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  }

  private onKeyDown(event: KeyboardEvent) {
    this.cancelEvent(event);
    this.pressed.add(event.key);
    if (event.key === 'Escape') {
      this.cancel();
      return;
    }
    if (event.key === 'Tab') {
      if (!(event.metaKey || event.altKey || event.ctrlKey)) {
        if (event.shiftKey) this.previous();
        else this.next();
      }
      return;
    }
    if (this.current?.onKeyDown?.(event)) return;
    const rtl = this.source.element.closest('[dir]')?.getAttribute('dir') === 'rtl';
    if (event.key === 'ArrowDown' || event.key === (rtl ? 'ArrowLeft' : 'ArrowRight')) {
      this.step(1);
    } else if (event.key === 'ArrowUp' || event.key === (rtl ? 'ArrowRight' : 'ArrowLeft')) {
      this.step(-1);
    }
  }

  private onKeyUp(event: KeyboardEvent) {
    this.cancelEvent(event);
    // Ignore the key release that belongs to the key press which started the drag.
    if (!this.pressed.delete(event.key)) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const button = this.activateButton();
    if (
      event.key === 'Enter' &&
      (event.altKey || (button && event.target instanceof Node && button.contains(event.target)))
    ) {
      this.activate(this.current);
    } else {
      this.drop();
    }
  }

  private onFocusIn(event: FocusEvent) {
    const target = event.target;
    if (target === this.activateButton()) return;
    if (target !== this.source.element) this.cancelEvent(event);
    if (!(target instanceof HTMLElement) || target === this.source.element) return;
    const dropTarget = this.findTarget(target);
    if (!dropTarget) {
      // Keep focus on drop targets while screen reader users explore the page.
      if (this.current) this.current.focus();
      else this.source.element.focus();
      return;
    }
    this.setCurrent(dropTarget, false);
  }

  private onFocusOut(event: FocusEvent) {
    const related = event.relatedTarget;
    if (related && related === this.activateButton()) {
      this.cancelEvent(event);
      return;
    }
    if (event.target !== this.source.element) this.cancelEvent(event);
    if (!(related instanceof HTMLElement)) {
      // Focus is leaving to nothing: restore it once the blur completes.
      queueMicrotask(() => {
        if (!this.active) return;
        const active = document.activeElement;
        if (!active || active === document.body) {
          if (this.current) this.current.focus();
          else this.source.element.focus();
        }
      });
    }
  }

  private onPointerDown(event: PointerEvent) {
    this.cancelEvent(event);
    this.virtualPointer = isVirtualPointerEvent(event);
  }

  private onClick(event: MouseEvent) {
    this.cancelEvent(event);
    if (!isVirtualClick(event) && !this.virtualPointer) return;
    this.virtualPointer = false;
    const node = event.target instanceof Element ? event.target : null;
    if (!node) return;
    const dropTarget = this.findTarget(node);
    const button = dropTarget?.activateButtonRef?.current;
    if (dropTarget && button?.contains(node)) {
      this.activate(dropTarget);
      return;
    }
    if (this.source.element.contains(node)) {
      this.cancel();
      return;
    }
    if (dropTarget) {
      this.setCurrent(dropTarget, false);
      this.drop();
    }
  }

  setCurrent(target: KeyboardDropTarget | null, focus = true) {
    if (target === this.current) return;
    if (this.current) {
      const { x, y } = center(this.current.ref.current);
      this.current.exit(x, y);
    }
    this.current = target;
    if (target) {
      const { x, y } = center(target.ref.current);
      target.enter(x, y);
      if (focus) target.focus();
    }
  }

  next() {
    const index = this.current ? this.valid.indexOf(this.current) : -1;
    if (!this.current || index < 0) {
      this.setCurrent(this.valid[0] ?? null);
      return;
    }
    if (index === this.valid.length - 1) this.cycleToSource(this.valid[0]!);
    else this.setCurrent(this.valid[index + 1]!);
  }

  previous() {
    const last = this.valid.at(-1) ?? null;
    const index = this.current ? this.valid.indexOf(this.current) : -1;
    if (!this.current || index < 0) {
      this.setCurrent(last);
      return;
    }
    if (index === 0) this.cycleToSource(last!);
    else this.setCurrent(this.valid[index - 1]!);
  }

  /** Tabbing past the last target returns to the source so users without Escape can cancel. */
  private cycleToSource(fallback: KeyboardDropTarget) {
    if (isHidden(this.source.element)) {
      this.setCurrent(fallback);
      return;
    }
    this.setCurrent(null);
    this.source.element.focus();
  }

  step(delta: number) {
    if (!this.valid.length) return;
    const index = this.current ? this.valid.indexOf(this.current) : -1;
    const next =
      index < 0
        ? delta > 0
          ? 0
          : this.valid.length - 1
        : (index + delta + this.valid.length) % this.valid.length;
    this.setCurrent(this.valid[next]!);
  }

  activate(target: KeyboardDropTarget | null) {
    if (!target?.activate) return;
    const { x, y } = center(target.ref.current);
    target.activate(x, y);
  }

  drop() {
    const target = this.current;
    if (!target) {
      this.cancel();
      return;
    }
    const operation = target.getOperation(this.types, this.source.allowedOperations);
    if (operation === 'cancel') {
      this.cancel();
      return;
    }
    const { x, y } = center(target.ref.current);
    target.drop(dragItemsToDropItems(this.source.items), operation, x, y);
    this.end(operation);
    announce(this.source.formatter.format('dropComplete'));
  }

  cancel() {
    this.setCurrent(null);
    this.end('cancel');
    announce(this.source.formatter.format('dropCanceled'));
  }

  private end(operation: DropOperation) {
    const target = this.current;
    this.teardown();
    if (session === this) session = undefined;
    const { x, y } = center(
      operation !== 'cancel' && target ? target.ref.current : this.source.element,
    );
    this.source.finish(operation, x, y);
    this.setCurrent(null);
    notify();
    const element = this.source.element;
    if (element.isConnected && !isHidden(element)) element.focus();
    // The source may be re-rendered by the drop (for example a reorder); restore focus after.
    queueMicrotask(() => {
      if (element.isConnected && !isHidden(element) && document.activeElement !== element) {
        element.focus();
      }
    });
  }
}

export function registerKeyboardDropTarget(target: KeyboardDropTarget) {
  targets.add(target);
  session?.update();
  return () => {
    targets.delete(target);
    session?.update();
  };
}

/** Starts an accessible drag session for keyboard, touch screen reader, or virtual input. */
export function startKeyboardDrag(source: KeyboardDragSource) {
  if (typeof document === 'undefined') return;
  session?.cancel();
  const next = new DragSession(source);
  session = next;
  next.setup();
  notify();
  if (source.modality === 'keyboard') next.next();
}

export function isKeyboardDragging() {
  return session !== undefined;
}

export function getKeyboardDragSession():
  | { types: DragTypes; allowedOperations: DropOperation[]; source: HTMLElement }
  | undefined {
  return session
    ? {
        types: session.types,
        allowedOperations: session.source.allowedOperations,
        source: session.source.element,
      }
    : undefined;
}

export function subscribeKeyboardDrag(listener: () => void) {
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
  };
}

/** Re-renders when a keyboard or screen reader drag session starts or ends. */
export function useKeyboardDragSession(): DragModality | null {
  const [modality, setModality] = useState<DragModality | null>(
    () => session?.source.modality ?? null,
  );
  useEffect(() => {
    const listener = () => setModality(session?.source.modality ?? null);
    listener();
    return subscribeKeyboardDrag(listener);
  }, []);
  return modality;
}

/** Moves the session to the first valid target matching the predicate. */
export function focusKeyboardDropTarget(predicate: (target: KeyboardDropTarget) => boolean) {
  const target = session?.valid.find(predicate);
  if (!session || !target) return false;
  session.setCurrent(target);
  return true;
}

export function getCurrentKeyboardDropTarget() {
  return session?.current ?? null;
}

export function completeKeyboardDrop(target: KeyboardDropTarget) {
  if (!session || !session.valid.includes(target)) return false;
  session.setCurrent(target, false);
  session.drop();
  return true;
}

export function cancelKeyboardDrag(source?: HTMLElement) {
  if (!session || (source && session.source.element !== source)) return false;
  session.cancel();
  return true;
}
