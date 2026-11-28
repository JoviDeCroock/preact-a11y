/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { useEffect, useState } from 'preact/hooks';

const hiddenStyle =
  'border:0;clip:rect(0 0 0 0);clip-path:inset(50%);height:1px;margin:-1px;overflow:hidden;padding:0;position:absolute;white-space:nowrap;width:1px';

let liveRegion: HTMLElement | null = null;
let clearTimer: ReturnType<typeof setTimeout> | undefined;

/** Announces a message through a shared, visually hidden polite live region. */
export function announce(message: string, timeout = 7000) {
  if (typeof document === 'undefined' || !message) return;
  if (!liveRegion || !liveRegion.isConnected) {
    liveRegion = document.createElement('div');
    liveRegion.setAttribute('aria-live', 'polite');
    liveRegion.setAttribute('aria-atomic', 'true');
    liveRegion.setAttribute('data-preact-a11y-announcer', '');
    liveRegion.style.cssText = hiddenStyle;
    document.body.append(liveRegion);
  }
  const node = document.createElement('div');
  node.textContent = message;
  liveRegion.replaceChildren(node);
  clearTimeout(clearTimer);
  clearTimer = setTimeout(() => node.remove(), timeout);
}

interface DescriptionNode {
  element: HTMLElement;
  refs: number;
}

const descriptions = new Map<string, DescriptionNode>();
let descriptionId = 0;

/**
 * Returns `aria-describedby` props pointing at a shared hidden node containing `text`, like
 * React Aria's `useDescription`. The node is created on mount and removed when unused.
 */
export function useDescription(text: string | undefined): { 'aria-describedby'?: string } {
  const [id, setId] = useState<string | undefined>(() => descriptions.get(text ?? '')?.element.id);

  useEffect(() => {
    if (!text || typeof document === 'undefined') {
      setId(undefined);
      return;
    }
    let entry = descriptions.get(text);
    if (!entry || !entry.element.isConnected) {
      const element = document.createElement('div');
      element.id = `preact-a11y-description-${++descriptionId}`;
      element.style.display = 'none';
      element.textContent = text;
      document.body.append(element);
      entry = { element, refs: 0 };
      descriptions.set(text, entry);
    }
    entry.refs++;
    setId(entry.element.id);
    return () => {
      const current = descriptions.get(text);
      if (current && --current.refs <= 0) {
        current.element.remove();
        descriptions.delete(text);
      }
    };
  }, [text]);

  return { 'aria-describedby': text ? id : undefined };
}
