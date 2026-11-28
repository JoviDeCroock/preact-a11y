/*
 * Copyright 2022 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject } from '../preactTypes';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';

export type AriaLandmarkRole =
  | 'main'
  | 'region'
  | 'search'
  | 'navigation'
  | 'form'
  | 'banner'
  | 'contentinfo'
  | 'complementary';

export interface AriaLandmarkProps {
  role: AriaLandmarkRole;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  /** Override focus placement, for example to focus a heading inside the landmark. */
  focus?: (direction: 'forward' | 'backward') => void;
}

export interface LandmarkAria {
  landmarkProps: Pick<
    JSX.HTMLAttributes<HTMLElement>,
    'aria-label' | 'aria-labelledby' | 'role' | 'tabIndex'
  >;
}

export interface LandmarkControllerOptions {
  from?: HTMLElement;
}

export interface LandmarkController {
  focusNext(options?: LandmarkControllerOptions): boolean;
  focusPrevious(options?: LandmarkControllerOptions): boolean;
  focusMain(): boolean;
  navigate(direction: 'forward' | 'backward', options?: LandmarkControllerOptions): boolean;
  dispose(): void;
}

type Direction = 'forward' | 'backward';

interface Landmark {
  element: HTMLElement;
  role: AriaLandmarkRole;
  label?: string;
  lastFocused?: HTMLElement;
  focus(direction: Direction): void;
  blur(): void;
}

/** Event dispatched (cancelable) on the focused element when landmark navigation wraps. */
export const LANDMARK_NAVIGATION_EVENT = 'react-aria-landmark-navigation';

const isDev = /* @__PURE__ */ (() => {
  try {
    return (
      (globalThis as { process?: { env?: { NODE_ENV?: string } } }).process?.env?.NODE_ENV !==
      'production'
    );
  } catch {
    return false;
  }
})();

class LandmarkManager {
  private landmarks: Landmark[] = [];
  private controllers = 0;
  private listening = false;

  constructor(private readonly doc: Document) {
    this.onKeyDown = this.onKeyDown.bind(this);
    this.onFocusIn = this.onFocusIn.bind(this);
    this.onFocusOut = this.onFocusOut.bind(this);
  }

  private setup() {
    if (this.listening) return;
    this.doc.addEventListener('keydown', this.onKeyDown, true);
    this.doc.addEventListener('focusin', this.onFocusIn, true);
    this.doc.addEventListener('focusout', this.onFocusOut, true);
    this.listening = true;
  }

  private teardown() {
    if (!this.listening || this.landmarks.length > 0 || this.controllers > 0) return;
    this.doc.removeEventListener('keydown', this.onKeyDown, true);
    this.doc.removeEventListener('focusin', this.onFocusIn, true);
    this.doc.removeEventListener('focusout', this.onFocusOut, true);
    this.listening = false;
  }

  get isListening() {
    return this.listening;
  }

  register(landmark: Landmark) {
    this.setup();
    const existing = this.landmarks.find((current) => current.element === landmark.element);
    if (existing) Object.assign(existing, { ...landmark, lastFocused: existing.lastFocused });
    else this.landmarks.push(landmark);
    this.checkLabels(landmark.role);
    return () => {
      this.landmarks = this.landmarks.filter((current) => current.element !== landmark.element);
      this.teardown();
    };
  }

  retainController() {
    this.controllers += 1;
    this.setup();
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.controllers -= 1;
      this.teardown();
    };
  }

  /** Connected landmarks in DOM order; an ancestor comes before the landmarks it contains. */
  private ordered() {
    return this.landmarks
      .filter((landmark) => landmark.element.isConnected)
      .sort((a, b) =>
        a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
      );
  }

  private checkLabels(role: AriaLandmarkRole) {
    if (!isDev) return;
    const withRole = this.landmarks.filter((landmark) => landmark.role === role);
    if (role === 'main' && withRole.length > 1)
      console.error('Page can contain no more than one landmark with the role "main".');
    if (withRole.length < 2) return;
    const unlabelled = withRole.filter((landmark) => !landmark.label);
    if (unlabelled.length) {
      console.warn(
        `Page contains more than one landmark with the '${role}' role. If two or more landmarks on a page share the same role, all must be labeled with an aria-label or aria-labelledby attribute: `,
        unlabelled.map((landmark) => landmark.element),
      );
      return;
    }
    const labels = withRole.map((landmark) => landmark.label);
    for (const label of new Set(labels.filter((item, index) => labels.indexOf(item) !== index)))
      console.warn(
        `Page contains more than one landmark with the '${role}' role and '${label}' label. If two or more landmarks on a page share the same role, they must have unique labels: `,
        withRole.filter((landmark) => landmark.label === label).map((landmark) => landmark.element),
      );
  }

  /** The innermost registered landmark containing `element`. */
  private closest(element: Element | null | undefined) {
    let node: Element | null | undefined = element;
    while (node && node !== this.doc.body) {
      const match = this.landmarks.find((landmark) => landmark.element === node);
      if (match) return match;
      node = node.parentElement;
    }
    return undefined;
  }

  private next(from: Element | null | undefined, backward: boolean) {
    const landmarks = this.ordered();
    if (!landmarks.length) return undefined;
    const current = this.closest(from);
    let index: number;
    if (current) index = landmarks.indexOf(current) + (backward ? -1 : 1);
    else if (from && from !== this.doc.body && from.isConnected) {
      // Start from the landmark nearest to the focused element in the given direction.
      const following = landmarks.findIndex(
        (landmark) =>
          from.compareDocumentPosition(landmark.element) & Node.DOCUMENT_POSITION_FOLLOWING,
      );
      if (backward) index = (following < 0 ? landmarks.length : following) - 1;
      else index = following;
      if (index < 0 && !backward) index = landmarks.length;
    } else index = backward ? landmarks.length - 1 : 0;

    const wrap = () => {
      if (index >= 0 && index < landmarks.length) return true;
      const target = from ?? this.doc.body;
      const allowed = target.dispatchEvent(
        new CustomEvent(LANDMARK_NAVIGATION_EVENT, {
          detail: { direction: backward ? 'backward' : 'forward' },
          bubbles: true,
          cancelable: true,
        }),
      );
      if (!allowed) return false;
      index = index < 0 ? landmarks.length - 1 : 0;
      return true;
    };

    if (!wrap()) return undefined;
    const start = index;
    // Skip landmarks hidden from assistive technology.
    while (landmarks[index]!.element.closest('[aria-hidden="true"]')) {
      index += backward ? -1 : 1;
      if (!wrap()) return undefined;
      if (index === start) return undefined;
    }
    return landmarks[index];
  }

  navigate(from: Element | null | undefined, backward: boolean) {
    const landmark = this.next(from, backward);
    if (!landmark) return false;
    const lastFocused = landmark.lastFocused;
    if (lastFocused && lastFocused.isConnected && landmark.element.contains(lastFocused)) {
      lastFocused.focus();
      return true;
    }
    if (!landmark.element.isConnected) return false;
    landmark.focus(backward ? 'backward' : 'forward');
    return true;
  }

  focusMain() {
    const main = this.ordered().find((landmark) => landmark.role === 'main');
    if (!main) return false;
    main.focus('forward');
    return true;
  }

  private onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'F6' || event.ctrlKey || event.metaKey) return;
    const handled = event.altKey
      ? this.focusMain()
      : this.navigate(
          event.target instanceof Element ? event.target : this.doc.activeElement,
          event.shiftKey,
        );
    if (handled) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  private onFocusIn(event: FocusEvent) {
    const target = event.target as HTMLElement | null;
    const landmark = this.closest(target);
    if (landmark && landmark.element !== target && target) landmark.lastFocused = target;
    const previous = event.relatedTarget as HTMLElement | null;
    if (previous) {
      const previousLandmark = this.closest(previous);
      if (previousLandmark?.element === previous) previousLandmark.blur();
    }
  }

  private onFocusOut(event: FocusEvent) {
    const next = event.relatedTarget;
    if (next && next !== this.doc) return;
    const target = event.target as HTMLElement | null;
    const landmark = this.closest(target);
    if (landmark && landmark.element === target) landmark.blur();
  }
}

// Store the manager on the document so duplicate copies of this package share one registry.
const managerSymbol = Symbol.for('preact-a11y-landmark-manager');

function getManager(doc: Document | undefined): LandmarkManager | null {
  if (!doc) return null;
  const holder = doc as unknown as Record<symbol, LandmarkManager | undefined>;
  return (holder[managerSymbol] ??= new LandmarkManager(doc));
}

/** Creates an imperative controller for F6-style landmark navigation. */
export function UNSTABLE_createLandmarkController(): LandmarkController {
  const doc = typeof document === 'undefined' ? undefined : document;
  const manager = getManager(doc);
  let release: (() => void) | undefined = manager?.retainController();
  const from = (options?: LandmarkControllerOptions) =>
    options?.from ?? (doc?.activeElement as HTMLElement | null);
  const navigate = (direction: Direction, options?: LandmarkControllerOptions) =>
    !!release && !!manager && manager.navigate(from(options), direction === 'backward');

  return {
    focusNext: (options) => navigate('forward', options),
    focusPrevious: (options) => navigate('backward', options),
    focusMain: () => !!release && !!manager && manager.focusMain(),
    navigate,
    dispose() {
      release?.();
      release = undefined;
    },
  };
}

/** Registers a labeled landmark for F6 / Shift+F6 / Alt+F6 and imperative navigation. */
export function useLandmark(props: AriaLandmarkProps, ref: RefObject<HTMLElement>): LandmarkAria {
  const { role, focus } = props;
  const label = props['aria-label'] || props['aria-labelledby'];
  const [isLandmarkFocused, setLandmarkFocused] = useState(false);

  useLayoutEffect(() => {
    const element = ref.current;
    const manager = getManager(element?.ownerDocument);
    if (!element || !manager) return;
    return manager.register({
      element,
      role,
      label,
      focus:
        focus ??
        (() => {
          // Make the landmark focusable only while it is the navigation target.
          setLandmarkFocused(true);
          element.setAttribute('tabindex', '-1');
          element.focus();
        }),
      blur: () => {
        setLandmarkFocused(false);
        if (!focus) element.removeAttribute('tabindex');
      },
    });
  }, [focus, label, ref, role]);

  useEffect(() => {
    if (isLandmarkFocused && ref.current && ref.current.ownerDocument.activeElement !== ref.current)
      ref.current.focus();
  }, [isLandmarkFocused, ref]);

  return {
    landmarkProps: {
      role,
      'aria-label': props['aria-label'],
      'aria-labelledby': props['aria-labelledby'],
      tabIndex: isLandmarkFocused ? -1 : undefined,
    },
  };
}
