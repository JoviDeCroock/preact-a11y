/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX } from '../preactTypes';
import { useEffect, useRef } from 'preact/hooks';
import { useFocus } from '../interactions/useFocus';
import { readFromDataTransfer, writeToDataTransfer } from './dataTransfer';
import type { DragItem, DropItem } from './types';

export interface ClipboardProps {
  getItems?: (details: { action: 'cut' | 'copy' }) => DragItem[];
  onCopy?: () => void;
  onCut?: () => void;
  onPaste?: (items: DropItem[]) => void;
  isDisabled?: boolean;
}

export interface ClipboardResult {
  clipboardProps: Pick<JSX.HTMLAttributes<HTMLElement>, 'onBlur' | 'onFocus'>;
}

type ClipboardEventName = 'beforecopy' | 'beforecut' | 'beforepaste' | 'copy' | 'cut' | 'paste';

// One document listener per event type, shared by every useClipboard instance.
const globalEvents = new Map<
  ClipboardEventName,
  { listener: (event: Event) => void; handlers: Set<(event: ClipboardEvent) => void> }
>();

function addGlobalListener(type: ClipboardEventName, handler: (event: ClipboardEvent) => void) {
  let entry = globalEvents.get(type);
  if (!entry) {
    const handlers = new Set<(event: ClipboardEvent) => void>();
    const listener = (event: Event) => {
      for (const current of handlers) current(event as ClipboardEvent);
    };
    entry = { listener, handlers };
    globalEvents.set(type, entry);
    document.addEventListener(type, listener);
  }
  entry.handlers.add(handler);
  const current = entry;
  return () => {
    current.handlers.delete(handler);
    if (current.handlers.size === 0) {
      document.removeEventListener(type, current.listener);
      globalEvents.delete(type);
    }
  };
}

/** Handles focused copy, cut, and paste interactions using native DataTransfer formats. */
export function useClipboard(options: ClipboardProps): ClipboardResult {
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const focused = useRef(false);
  const { focusProps } = useFocus({
    onFocusChange: (isFocused) => {
      focused.current = isFocused;
    },
  });

  useEffect(() => {
    if (options.isDisabled || typeof document === 'undefined') return;

    // The before* events enable the browser's Copy/Cut/Paste menu items (e.g. in Safari).
    const handleBeforeCopy = (event: Event) => {
      if (focused.current && optionsRef.current.getItems) event.preventDefault();
    };
    const handleBeforeCut = (event: Event) => {
      const current = optionsRef.current;
      if (focused.current && current.getItems && current.onCut) event.preventDefault();
    };
    const handleBeforePaste = (event: Event) => {
      // clipboardData types are unavailable here, so pasting is enabled for any data.
      if (focused.current && optionsRef.current.onPaste) event.preventDefault();
    };
    const handleCopy = (event: ClipboardEvent) => {
      const current = optionsRef.current;
      if (!focused.current || !current.getItems) return;
      event.preventDefault();
      if (!event.clipboardData) return;
      writeToDataTransfer(event.clipboardData, current.getItems({ action: 'copy' }));
      current.onCopy?.();
    };
    const handleCut = (event: ClipboardEvent) => {
      const current = optionsRef.current;
      if (!focused.current || !current.getItems || !current.onCut) return;
      event.preventDefault();
      if (!event.clipboardData) return;
      writeToDataTransfer(event.clipboardData, current.getItems({ action: 'cut' }));
      current.onCut();
    };
    const handlePaste = (event: ClipboardEvent) => {
      const current = optionsRef.current;
      if (!focused.current || !current.onPaste) return;
      event.preventDefault();
      if (!event.clipboardData) return;
      current.onPaste(readFromDataTransfer(event.clipboardData));
    };

    const removers = [
      addGlobalListener('beforecopy', handleBeforeCopy),
      addGlobalListener('beforecut', handleBeforeCut),
      addGlobalListener('beforepaste', handleBeforePaste),
      addGlobalListener('copy', handleCopy),
      addGlobalListener('cut', handleCut),
      addGlobalListener('paste', handlePaste),
    ];
    return () => {
      for (const remove of removers) remove();
    };
  }, [options.isDisabled]);

  return { clipboardProps: focusProps };
}
