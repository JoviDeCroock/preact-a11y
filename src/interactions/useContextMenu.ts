/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { useRef } from 'preact/hooks';
import type { JSX, TargetedKeyboardEvent, TargetedMouseEvent } from '../preactTypes';
import { mergeProps } from '../utils/mergeProps';
import { isIOS, isMac } from '../utils/platform';
import { useLongPress } from './useLongPress';

export interface ContextMenuEvent {
  /** How the context menu was requested. Preact A11y extension. */
  pointerType: 'keyboard' | 'mouse' | 'touch';
  /** The element the context menu was requested for. */
  target: Element;
  /** X position relative to the target. */
  x: number;
  /** Y position relative to the target. */
  y: number;
}

export interface ContextMenuProps {
  /** Whether context menu requests should be ignored. Preact A11y extension. */
  isDisabled?: boolean;
  /** Handler called when the user requests a context menu. */
  onContextMenu?: (event: ContextMenuEvent) => void;
}

export interface ContextMenuAria {
  /** Props to spread on the target element. */
  contextMenuProps: JSX.HTMLAttributes<HTMLElement>;
}

/**
 * Handles context menu requests from the mouse (right click), the keyboard (the ContextMenu key,
 * Shift+F10, and Control+Enter on macOS), and long press on iOS, where browsers don't fire a
 * contextmenu event.
 */
export function useContextMenu(props: ContextMenuProps = {}): ContextMenuAria {
  const { onContextMenu, isDisabled } = props;
  const firedContextMenuEvent = useRef(false);
  const keyboardRequest = useRef(false);

  const { longPressProps } = useLongPress({
    isDisabled: isDisabled || !onContextMenu || !isIOS(),
    pointerType: 'touch',
    onLongPressStart() {
      firedContextMenuEvent.current = false;
    },
    onLongPress(event) {
      if (!firedContextMenuEvent.current) {
        onContextMenu?.({ pointerType: 'touch', target: event.target, x: event.x, y: event.y });
      } else {
        firedContextMenuEvent.current = false;
      }
    },
  });

  if (!onContextMenu || isDisabled) return { contextMenuProps: {} };

  const openFromKeyboard = (target: HTMLElement) => {
    const rect = target.getBoundingClientRect();
    onContextMenu({ pointerType: 'keyboard', target, x: rect.width / 2, y: rect.height / 2 });
  };

  return {
    contextMenuProps: mergeProps<Record<string, unknown>>(
      isIOS() ? (longPressProps as Record<string, unknown>) : {},
      {
        onContextMenu(event: TargetedMouseEvent<HTMLElement>) {
          event.stopPropagation();
          event.preventDefault();
          firedContextMenuEvent.current = true;
          // The keyboard shortcut was already handled on keydown.
          if (keyboardRequest.current) {
            keyboardRequest.current = false;
            return;
          }
          const rect = event.currentTarget.getBoundingClientRect();
          onContextMenu({
            pointerType: 'mouse',
            target: event.currentTarget,
            x: event.clientX - rect.x,
            y: event.clientY - rect.y,
          });
        },
        onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
          const target = event.currentTarget;
          if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
            event.preventDefault();
            event.stopPropagation();
            // Some browsers still dispatch a contextmenu event after the shortcut.
            keyboardRequest.current = true;
            setTimeout(() => {
              keyboardRequest.current = false;
            }, 100);
            openFromKeyboard(target);
          } else if (isMac() && event.ctrlKey && event.key === 'Enter') {
            // Control + Enter opens the context menu on macOS with VoiceOver and some keyboard
            // setups; the browser may also fire a contextmenu event, so wait for it first.
            firedContextMenuEvent.current = false;
            event.stopPropagation();
            setTimeout(() => {
              if (!firedContextMenuEvent.current) openFromKeyboard(target);
              else firedContextMenuEvent.current = false;
            }, 10);
          }
        },
      },
    ) as JSX.HTMLAttributes<HTMLElement>,
  };
}
