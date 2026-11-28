/*
 * Copyright 2024 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject, TargetedKeyboardEvent } from '../preactTypes';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { cancelFrame, requestFrame as nextFrame } from '../utils/animationFrame';

export interface AriaDisclosureProps {
  isExpanded?: boolean;
  defaultExpanded?: boolean;
  isDisabled?: boolean;
  onExpandedChange?: (isExpanded: boolean) => void;
}

/** Applies `hidden="until-found"` to a collapsed panel so find-in-page can reveal it. */
export function syncDisclosurePanel(panel: Element, isExpanded: boolean) {
  if (isExpanded) panel.removeAttribute('hidden');
  else if (panel.getAttribute('hidden') !== 'until-found')
    panel.setAttribute('hidden', 'until-found');
}

export interface DisclosureAria {
  isExpanded: boolean;
  /** Toggles the expanded state, respecting controlled props. */
  toggle(): void;
  setExpanded(isExpanded: boolean): void;
  buttonProps: JSX.ButtonHTMLAttributes<HTMLButtonElement>;
  panelProps: JSX.HTMLAttributes<HTMLDivElement>;
}

/**
 * Provides the behavior and accessibility implementation for a disclosure. Pass the panel `ref`
 * so collapsed content uses `hidden="until-found"`, which lets find-in-page reveal it: the
 * browser fires `beforematch` and the disclosure expands.
 */
export function useDisclosure(
  props: AriaDisclosureProps = {},
  ref?: RefObject<HTMLElement>,
): DisclosureAria {
  const [uncontrolled, setUncontrolled] = useState(props.defaultExpanded ?? false);
  const isExpanded = props.isExpanded ?? uncontrolled;
  const generatedId = useId();
  const buttonId = `preact-a11y-disclosure-trigger-${generatedId}`;
  const panelId = `preact-a11y-disclosure-panel-${generatedId}`;
  const raf = useRef<number | null>(null);
  const heldKey = useRef<string | null>(null);
  const latest = useRef({ isExpanded, props });
  latest.current = { isExpanded, props };

  function setExpanded(next: boolean) {
    const { props: current, isExpanded: expanded } = latest.current;
    if (next === expanded) return;
    if (current.isExpanded === undefined) setUncontrolled(next);
    current.onExpandedChange?.(next);
  }

  function toggle() {
    setExpanded(!latest.current.isExpanded);
  }

  useLayoutEffect(() => {
    if (raf.current != null) cancelFrame(raf.current);
    raf.current = null;
  }, [isExpanded]);

  // Runs after every render: the panel may re-render separately and reset `hidden`.
  useLayoutEffect(() => {
    if (ref?.current) syncDisclosurePanel(ref.current, isExpanded);
  });

  useEffect(() => {
    const panel = ref?.current;
    if (!panel) return;
    const onBeforeMatch = () => {
      // The browser removes `hidden` after this event. If the state does not end up expanded
      // (for example a controlled disclosure that refuses), restore it on the next frame.
      raf.current = nextFrame(() => {
        raf.current = null;
        if (!latest.current.isExpanded) panel.setAttribute('hidden', 'until-found');
      });
      toggle();
    };
    panel.addEventListener('beforematch', onBeforeMatch);
    return () => {
      panel.removeEventListener('beforematch', onBeforeMatch);
      if (raf.current != null) cancelFrame(raf.current);
    };
  }, [ref]);

  return {
    isExpanded,
    toggle,
    setExpanded,
    buttonProps: {
      id: buttonId,
      type: 'button',
      disabled: props.isDisabled,
      'aria-controls': panelId,
      'aria-expanded': isExpanded,
      onKeyDown(event: TargetedKeyboardEvent<HTMLButtonElement>) {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        // Holding Enter repeats keydown (and native clicks); only the first press toggles.
        if (event.repeat || heldKey.current === event.key) event.preventDefault();
        heldKey.current = event.key;
      },
      onKeyUp(event: TargetedKeyboardEvent<HTMLButtonElement>) {
        if (event.key === heldKey.current) heldKey.current = null;
      },
      onBlur() {
        heldKey.current = null;
      },
      onClick() {
        if (props.isDisabled) return;
        toggle();
      },
    } satisfies JSX.ButtonHTMLAttributes<HTMLButtonElement>,
    panelProps: {
      id: panelId,
      role: 'region' as const,
      hidden: !isExpanded,
      'aria-hidden': isExpanded ? undefined : true,
      'aria-labelledby': buttonId,
    } satisfies JSX.HTMLAttributes<HTMLDivElement>,
  };
}
