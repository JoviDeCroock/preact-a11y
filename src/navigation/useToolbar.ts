/*
 * Copyright 2023 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject, TargetedFocusEvent, TargetedKeyboardEvent } from '../preactTypes';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useLocale } from '../i18n/I18nProvider';
import { getFocusableElements } from './domFocus';

export interface AriaToolbarProps {
  id?: string;
  orientation?: 'horizontal' | 'vertical';
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
}

/**
 * Provides toolbar semantics and arrow-key navigation across every focusable descendant,
 * including those inside nested groups. Tab and Shift+Tab leave the toolbar, and focus returns to
 * the last focused item when the keyboard brings it back. A toolbar nested inside another one
 * becomes a `group` and defers keyboard handling to the outer toolbar.
 */
export function useToolbar(props: AriaToolbarProps, ref: RefObject<HTMLElement>) {
  const orientation = props.orientation ?? 'horizontal';
  const { direction } = useLocale();
  const [isInToolbar, setInToolbar] = useState(false);
  const lastFocused = useRef<HTMLElement | null>(null);
  const pointerEntry = useRef(false);

  useLayoutEffect(() => {
    setInToolbar(Boolean(ref.current?.parentElement?.closest('[role="toolbar"]')));
  });

  const shouldReverse = direction === 'rtl' && orientation === 'horizontal';

  function onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
    const root = ref.current;
    const target = event.target as HTMLElement | null;
    // Ignore events from portalled content rendered outside the toolbar's DOM.
    if (
      !root ||
      !target ||
      !root.contains(target) ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    const items = getFocusableElements(root);
    if (!items.length) return;
    const active = (root.ownerDocument.activeElement as HTMLElement | null) ?? target;
    let current = items.indexOf(active);
    if (current < 0) current = items.findIndex((item) => item.contains(active));

    if (event.key === 'Tab') {
      // Move to the first or last item and let the browser move focus out from there.
      lastFocused.current = active;
      (event.shiftKey ? items[0] : items.at(-1))?.focus();
      return;
    }

    let offset = 0;
    if (
      (orientation === 'horizontal' && event.key === 'ArrowRight') ||
      (orientation === 'vertical' && event.key === 'ArrowDown')
    )
      offset = shouldReverse ? -1 : 1;
    else if (
      (orientation === 'horizontal' && event.key === 'ArrowLeft') ||
      (orientation === 'vertical' && event.key === 'ArrowUp')
    )
      offset = shouldReverse ? 1 : -1;
    let next: HTMLElement | undefined;
    if (offset) {
      // Arrow keys do not wrap.
      const index = current < 0 ? (offset > 0 ? 0 : items.length - 1) : current + offset;
      next = items[index] ?? items[current];
    } else if (event.key === 'Home') next = items[0];
    else if (event.key === 'End') next = items.at(-1);
    else return;

    // Prevent nested groups (and the page) from also handling the key.
    event.preventDefault();
    event.stopPropagation();
    if (next && next !== active) {
      next.focus();
      next.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
  }

  function onBlur(event: TargetedFocusEvent<HTMLElement>) {
    const related = event.relatedTarget as Node | null;
    if (!event.currentTarget.contains(related) && !lastFocused.current)
      lastFocused.current = event.target as HTMLElement;
  }

  function onFocus(event: TargetedFocusEvent<HTMLElement>) {
    const related = event.relatedTarget as Node | null;
    const fromPointer = pointerEntry.current;
    pointerEntry.current = false;
    if (lastFocused.current && !event.currentTarget.contains(related)) {
      const previous = lastFocused.current;
      lastFocused.current = null;
      // Keyboard re-entry restores the last focused item; pointer focus goes where clicked.
      if (!fromPointer && previous.isConnected && previous !== event.target) previous.focus();
    }
  }

  return {
    toolbarProps: {
      id: props.id,
      role: isInToolbar ? ('group' as const) : ('toolbar' as const),
      'aria-orientation': orientation,
      'aria-label': props['aria-label'],
      'aria-labelledby': props['aria-label'] == null ? props['aria-labelledby'] : undefined,
      'aria-describedby': props['aria-describedby'],
      onKeyDownCapture: isInToolbar ? undefined : onKeyDown,
      onFocusCapture: isInToolbar ? undefined : onFocus,
      onBlurCapture: isInToolbar ? undefined : onBlur,
      onPointerDownCapture: isInToolbar
        ? undefined
        : () => {
            pointerEntry.current = true;
          },
    } satisfies JSX.HTMLAttributes<HTMLElement>,
  };
}
