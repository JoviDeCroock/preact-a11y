/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject, TargetedFocusEvent } from '../preactTypes';
import { useEffect, useId as usePreactId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { focusSafely } from '../overlays/focusUtils';
import { useOverlayFocusContain } from '../overlays/Overlay';

export interface AriaDialogProps {
  /** The accessibility role for the dialog. @default 'dialog' */
  role?: 'alertdialog' | 'dialog';
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-details'?: string;
  /**
   * Whether the dialog is performing an entry animation. Focus moves to the dialog once it has
   * entered.
   */
  isEntering?: boolean;
}

export interface DialogAria {
  /** Props for the dialog container element. */
  dialogProps: JSX.HTMLAttributes<HTMLElement>;
  /** Props for the dialog title element. */
  titleProps: JSX.HTMLAttributes<HTMLElement>;
  /** Props for the dialog content (description) element, used by alert dialogs. */
  contentProps: JSX.HTMLAttributes<HTMLElement>;
}

/**
 * Returns a stable id plus whether an element with that id is currently rendered, so that
 * aria-labelledby/aria-describedby never point to missing elements.
 */
function useSlotId(prefix: string): [id: string, isRendered: boolean] {
  const id = `${prefix}-${usePreactId()}`;
  const [isRendered, setRendered] = useState(true);
  useLayoutEffect(() => {
    const exists = typeof document !== 'undefined' && !!document.getElementById(id);
    if (exists !== isRendered) setRendered(exists);
  });
  return [id, isRendered];
}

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

function hasAccessibleName(element: Element) {
  if (element.getAttribute('aria-label')) return true;
  const labelledBy = element.getAttribute('aria-labelledby');
  if (!labelledBy) return false;
  const doc = element.ownerDocument;
  return labelledBy.split(/\s+/).some((id) => !!id && !!doc.getElementById(id));
}

function isFocusWithin(element: Element) {
  const active = element.ownerDocument.activeElement;
  return !!active && element.contains(active);
}

/**
 * Provides the behavior and accessibility implementation for a dialog: role, labelling from a
 * title element, and moving focus to the dialog on mount when nothing inside it is focused.
 *
 * `ref` is optional for backwards compatibility; without it the dialog is not focused on mount.
 */
export function useDialog(
  props: AriaDialogProps = {},
  ref?: RefObject<HTMLElement | null>,
): DialogAria {
  const { role = 'dialog', isEntering } = props;
  const [titleId, hasTitle] = useSlotId('preact-a11y-dialog-title');
  const [contentId, hasContent] = useSlotId('preact-a11y-dialog-content');
  // Only alert dialogs are automatically described by their content.
  const autoContentId =
    role === 'alertdialog' && !props['aria-describedby'] ? contentId : undefined;
  const describedBy = props['aria-describedby'] ?? (hasContent ? autoContentId : undefined);
  const isRefocusing = useRef(false);

  // Focus the dialog itself on mount (or once it has entered), unless a child is already focused.
  useEffect(() => {
    const element = ref?.current;
    if (isEntering || !element || isFocusWithin(element)) return;
    focusSafely(element);
    // VoiceOver on iOS does not announce a dialog until it has rendered; blur and re-focus it
    // after a short delay to work around this.
    const timeout = setTimeout(() => {
      const active = element.ownerDocument.activeElement;
      if (active === element || active === element.ownerDocument.body) {
        isRefocusing.current = true;
        element.blur();
        focusSafely(element);
        isRefocusing.current = false;
      }
    }, 500);
    return () => clearTimeout(timeout);
  }, [ref, isEntering]);

  useOverlayFocusContain();

  // Warn in development when the dialog has no accessible name, e.g. because the title is not
  // rendered. Checks the DOM since wrappers may add aria-labelledby themselves.
  const hasWarned = useRef(false);
  useEffect(() => {
    const element = ref?.current;
    if (!isDev || hasWarned.current || !element || hasAccessibleName(element)) return;
    hasWarned.current = true;
    console.warn(
      'A dialog must have a title for accessibility. ' +
        'Either provide an aria-label or aria-labelledby prop, or render a heading element inside the dialog.',
    );
  });

  return {
    dialogProps: {
      id: props.id,
      role,
      tabIndex: -1,
      'aria-label': props['aria-label'],
      'aria-labelledby':
        props['aria-labelledby'] ?? (props['aria-label'] || !hasTitle ? undefined : titleId),
      'aria-describedby': describedBy,
      'aria-details': props['aria-details'],
      // Stop blur events from the refocus workaround reaching overlays that close on blur.
      onBlur(event: TargetedFocusEvent<HTMLElement>) {
        if (isRefocusing.current) event.stopPropagation();
      },
    },
    titleProps: {
      id: titleId,
    },
    contentProps: {
      id: autoContentId,
    },
  };
}
