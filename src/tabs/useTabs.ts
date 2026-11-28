/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject, TargetedKeyboardEvent } from '../preactTypes';
import { useRef } from 'preact/hooks';
import { useLocale } from '../i18n/I18nProvider';
import { isTypeaheadKey, useHasTabbableChild } from '../navigation/domFocus';

export type TabOrientation = 'horizontal' | 'vertical';
export type KeyboardActivation = 'automatic' | 'manual';

export interface AriaTabListProps {
  id?: string;
  orientation?: TabOrientation;
  /** Whether tabs are activated automatically on focus or manually. @default 'automatic' */
  keyboardActivation?: KeyboardActivation;
  /** Whether focus wraps from the last tab to the first and vice versa. @default true */
  shouldFocusWrap?: boolean;
  /** Whether the whole tab list is disabled. */
  isDisabled?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
}

export function useTabList(props: AriaTabListProps = {}) {
  return {
    tabListProps: {
      id: props.id,
      role: 'tablist' as const,
      'aria-orientation': props.orientation ?? 'horizontal',
      'aria-label': props['aria-label'],
      'aria-labelledby': props['aria-labelledby'],
      'aria-describedby': props['aria-describedby'],
    } satisfies JSX.HTMLAttributes<HTMLDivElement>,
  };
}

/** Builds a DOM id fragment from a collection key; whitespace is not valid in id references. */
export function tabKeyToId(key: string) {
  return key.replace(/\s+/g, '');
}

export interface AriaTabProps {
  id: string;
  itemKey: string;
  panelId: string;
  isSelected: boolean;
  isDisabled?: boolean;
  /**
   * Whether this tab receives `tabIndex=0`. Defaults to `isSelected`; set it to keep a focused,
   * not-yet-activated tab tabbable with manual activation.
   */
  isFocusTarget?: boolean;
  orientation?: TabOrientation;
  keyboardActivation?: KeyboardActivation;
  /** Whether arrow-key focus wraps at either end. @default true */
  shouldFocusWrap?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  onSelect: (id: string) => void;
  /** Called when keyboard navigation moves focus to another tab. */
  onFocusChange?: (id: string) => void;
}

function tabsFor(element: HTMLElement): HTMLElement[] {
  const list = element.closest('[role="tablist"]');
  if (!list) return [];
  return Array.from(list.querySelectorAll<HTMLElement>('[role="tab"]')).filter(
    (tab) =>
      tab.closest('[role="tablist"]') === list && tab.getAttribute('aria-disabled') !== 'true',
  );
}

function tabKey(tab: HTMLElement) {
  return tab.dataset.key ?? tab.id;
}

const TYPEAHEAD_TIMEOUT = 1000;

export function useTab(props: AriaTabProps) {
  const orientation = props.orientation ?? 'horizontal';
  const activation = props.keyboardActivation ?? 'automatic';
  const shouldFocusWrap = props.shouldFocusWrap ?? true;
  const { direction, locale } = useLocale();
  const search = useRef({
    text: '',
    timeout: undefined as ReturnType<typeof setTimeout> | undefined,
  });

  function focusTab(tab: HTMLElement | undefined, event: Event) {
    if (!tab) return;
    event.preventDefault();
    tab.focus();
    const key = tabKey(tab);
    props.onFocusChange?.(key);
    if (activation === 'automatic') props.onSelect(key);
  }

  function move(event: TargetedKeyboardEvent<HTMLElement>, offset: 1 | -1) {
    const tabs = tabsFor(event.currentTarget);
    if (!tabs.length) return;
    const current = tabs.indexOf(event.currentTarget);
    let index = current < 0 ? (offset > 0 ? 0 : tabs.length - 1) : current + offset;
    if (index < 0 || index >= tabs.length) {
      if (!shouldFocusWrap) {
        event.preventDefault();
        return;
      }
      index = (index + tabs.length) % tabs.length;
    }
    focusTab(tabs[index], event);
  }

  function typeahead(event: TargetedKeyboardEvent<HTMLElement>) {
    const state = search.current;
    if (event.key === ' ' && !state.text) return false;
    clearTimeout(state.timeout);
    state.text += event.key;
    state.timeout = setTimeout(() => (state.text = ''), TYPEAHEAD_TIMEOUT);
    const tabs = tabsFor(event.currentTarget);
    const current = Math.max(0, tabs.indexOf(event.currentTarget));
    const collator = new Intl.Collator(locale, { usage: 'search', sensitivity: 'base' });
    const ordered = [...tabs.slice(current), ...tabs.slice(0, current)];
    const match = ordered.find((tab) => {
      const text = (tab.textContent ?? '').trim().slice(0, state.text.length);
      return collator.compare(text, state.text) === 0;
    });
    if (match && match !== event.currentTarget) focusTab(match, event);
    else if (match) event.preventDefault();
    return true;
  }

  const isFocusTarget = props.isFocusTarget ?? props.isSelected;

  return {
    tabProps: {
      id: props.id,
      role: 'tab' as const,
      type: 'button',
      tabIndex: isFocusTarget && !props.isDisabled ? 0 : -1,
      'aria-controls': props.isSelected ? props.panelId : undefined,
      'aria-disabled': props.isDisabled || undefined,
      'aria-selected': props.isSelected,
      'aria-label': props['aria-label'],
      'aria-labelledby': props['aria-labelledby'],
      onClick() {
        if (!props.isDisabled) props.onSelect(props.itemKey);
      },
      onKeyDown(event: TargetedKeyboardEvent<HTMLButtonElement>) {
        if (props.isDisabled || event.altKey) return;
        const rtl = direction === 'rtl';
        // Horizontal tabs flip in RTL. Vertical tabs also accept left/right, which follow the
        // reading direction (left means "previous" in LTR and "next" in RTL).
        const previousKeys =
          orientation === 'horizontal'
            ? [rtl ? 'ArrowRight' : 'ArrowLeft']
            : ['ArrowUp', rtl ? 'ArrowRight' : 'ArrowLeft'];
        const nextKeys =
          orientation === 'horizontal'
            ? [rtl ? 'ArrowLeft' : 'ArrowRight']
            : ['ArrowDown', rtl ? 'ArrowLeft' : 'ArrowRight'];

        if (previousKeys.includes(event.key)) move(event, -1);
        else if (nextKeys.includes(event.key)) move(event, 1);
        else if (event.key === 'Home' || event.key === 'End') {
          const tabs = tabsFor(event.currentTarget);
          focusTab(event.key === 'Home' ? tabs[0] : tabs.at(-1), event);
        } else if (event.key === 'Enter' || event.key === ' ') {
          if (activation === 'manual' || !props.isSelected) {
            event.preventDefault();
            props.onSelect(props.itemKey);
          }
        } else if (isTypeaheadKey(event)) {
          typeahead(event);
        }
      },
    } satisfies JSX.ButtonHTMLAttributes<HTMLButtonElement>,
    isSelected: props.isSelected,
    isDisabled: props.isDisabled ?? false,
  };
}

export interface AriaTabPanelProps {
  id: string;
  tabId: string;
  isSelected: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-details'?: string;
}

/**
 * Provides tab panel semantics. Pass a `ref` so the panel only becomes tabbable when it has no
 * tabbable content of its own; without one the panel is always tabbable.
 */
export function useTabPanel(props: AriaTabPanelProps, ref?: RefObject<Element>) {
  const fallbackRef = useRef<Element>(null);
  const hasTabbableChild = useHasTabbableChild(ref ?? fallbackRef, {
    isDisabled: !ref || !props.isSelected,
  });
  const labelledBy = [props['aria-labelledby'], props['aria-label'] ? undefined : props.tabId]
    .filter(Boolean)
    .join(' ');
  return {
    tabPanelProps: {
      id: props.id,
      role: 'tabpanel' as const,
      tabIndex: hasTabbableChild || !props.isSelected ? undefined : 0,
      hidden: !props.isSelected,
      'aria-label': props['aria-label'],
      'aria-labelledby': labelledBy || undefined,
      'aria-describedby': props['aria-describedby'],
      'aria-details': props['aria-details'],
    } satisfies JSX.HTMLAttributes<HTMLDivElement>,
  };
}
