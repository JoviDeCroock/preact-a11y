/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type {
  JSX,
  TargetedKeyboardEvent,
  TargetedMouseEvent,
  TargetedPointerEvent,
} from '../preactTypes';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useLongPress } from '../interactions/useLongPress';
import { useLocalizedStringFormatter } from '../i18n/localizedStrings';

export type MenuTriggerType = 'press' | 'longPress' | 'contextMenu';
export type MenuFocusStrategy = 'first' | 'last';

export interface AriaMenuTriggerProps {
  isOpen: boolean;
  isDisabled?: boolean;
  triggerId: string;
  menuId: string;
  /**
   * Called to open or close the menu. `focusStrategy` is `'first'`/`'last'` for keyboard and
   * virtual opens and `undefined` for pointer opens (the menu is focused without an active item).
   */
  onOpenChange: (isOpen: boolean, focusStrategy?: MenuFocusStrategy) => void;
  /** How the menu is opened. @default 'press' */
  trigger?: MenuTriggerType;
  /** The popup type, reflected by `aria-haspopup`. @default 'menu' */
  type?: 'menu' | 'listbox';
  /** The current focus strategy, forwarded to `menuProps.autoFocus`. */
  focusStrategy?: MenuFocusStrategy | null;
  /** Long-press threshold in milliseconds. @default 500 */
  longPressThreshold?: number;
}

const strings = {
  'en-US': { longPressMessage: 'Long press or press Alt + ArrowDown to open menu' },
  'fr-FR': {
    longPressMessage:
      'Appuyez de manière prolongée ou appuyez sur Alt + Flèche vers le bas pour ouvrir le menu.',
  },
  'de-DE': {
    longPressMessage: 'Drücken Sie lange oder drücken Sie Alt + Nach-unten, um das Menü zu öffnen',
  },
  'es-ES': { longPressMessage: 'Mantenga pulsado o pulse Alt + flecha abajo para abrir el menú' },
  'ja-JP': { longPressMessage: '長押しまたは Alt+下矢印キーでメニューを開く' },
  'nl-NL': {
    longPressMessage: 'Druk lang op Alt + pijl-omlaag of druk op Alt om het menu te openen',
  },
};

let descriptionCount = 0;
const descriptionNodes = new Map<string, { node: HTMLElement; refs: number }>();

/** Shares one hidden description node per message, like React Aria's `useDescription`. */
function useDescription(message: string | undefined): string | undefined {
  const [id, setId] = useState<string>();
  useEffect(() => {
    if (!message || typeof document === 'undefined') return;
    let entry = descriptionNodes.get(message);
    if (!entry) {
      const node = document.createElement('div');
      node.id = `preact-a11y-description-${++descriptionCount}`;
      node.style.display = 'none';
      node.textContent = message;
      document.body.append(node);
      entry = { node, refs: 0 };
      descriptionNodes.set(message, entry);
    }
    entry.refs += 1;
    setId(entry.node.id);
    return () => {
      const current = descriptionNodes.get(message);
      if (!current || --current.refs > 0) return;
      current.node.remove();
      descriptionNodes.delete(message);
    };
  }, [message]);
  return message ? id : undefined;
}

export interface MenuTriggerAria {
  menuTriggerProps: JSX.ButtonHTMLAttributes<HTMLButtonElement> & {
    'aria-describedby'?: string;
    onKeyDown(event: TargetedKeyboardEvent<HTMLButtonElement>): void;
  };
  menuProps: {
    id?: string;
    'aria-labelledby'?: string;
    autoFocus: boolean | MenuFocusStrategy;
    onClose: () => void;
  };
}

export function useMenuTrigger(props: AriaMenuTriggerProps): MenuTriggerAria {
  const { isDisabled, isOpen, trigger = 'press', type = 'menu' } = props;
  const suppressClick = useRef(false);
  const stringFormatter = useLocalizedStringFormatter(strings, 'preact-a11y/menu');
  const descriptionId = useDescription(
    trigger === 'longPress' && !isDisabled ? stringFormatter.format('longPressMessage') : undefined,
  );

  function open(strategy?: MenuFocusStrategy) {
    if (!isDisabled) props.onOpenChange(true, strategy);
  }

  function toggle(strategy?: MenuFocusStrategy) {
    if (!isDisabled) props.onOpenChange(!isOpen, strategy);
  }

  const { longPressProps } = useLongPress({
    isDisabled: isDisabled || trigger !== 'longPress',
    threshold: props.longPressThreshold,
    onLongPressStart() {
      if (isOpen) props.onOpenChange(false);
    },
    onLongPress() {
      suppressClick.current = true;
      open('first');
    },
  });

  const popupProps =
    trigger === 'contextMenu'
      ? {}
      : {
          'aria-controls': isOpen ? props.menuId : undefined,
          'aria-expanded': isOpen,
          'aria-haspopup': type === 'listbox' ? ('listbox' as const) : ('menu' as const),
        };

  return {
    menuTriggerProps: {
      id: props.triggerId,
      type: 'button',
      disabled: isDisabled,
      'aria-describedby': descriptionId,
      ...popupProps,
      ...(trigger === 'longPress' ? longPressProps : {}),
      onPointerDown(event: TargetedPointerEvent<HTMLButtonElement>) {
        if (trigger === 'longPress') longPressProps.onPointerDown?.(event as never);
        if (trigger !== 'press' || isDisabled || event.button !== 0) return;
        if (event.pointerType === 'touch') return;
        // Mouse and pen open on press start so press-drag-release selection works.
        suppressClick.current = true;
        event.currentTarget.focus({ preventScroll: true });
        toggle();
      },
      onMouseDown(event: TargetedMouseEvent<HTMLButtonElement>) {
        // Keep focus where the pointer handler put it instead of the default mousedown focus.
        if (suppressClick.current) event.preventDefault();
      },
      onClick(event: TargetedMouseEvent<HTMLButtonElement>) {
        if (suppressClick.current) {
          suppressClick.current = false;
          return;
        }
        if (trigger !== 'press') return;
        // Touch toggles on release; virtual clicks (screen readers) focus the first item.
        toggle(event.detail === 0 ? 'first' : undefined);
      },
      onContextMenu(event: TargetedMouseEvent<HTMLButtonElement>) {
        if (trigger === 'longPress') {
          longPressProps.onContextMenu?.(event as never);
          return;
        }
        if (trigger !== 'contextMenu' || isDisabled) return;
        event.preventDefault();
        open();
      },
      onKeyDown(event: TargetedKeyboardEvent<HTMLButtonElement>) {
        if (isDisabled || trigger === 'contextMenu' || event.defaultPrevented) return;
        const isPress = trigger === 'press';
        let handled = true;
        switch (event.key) {
          case 'Enter':
          case ' ':
            if (isPress === event.altKey) handled = false;
            else toggle('first');
            break;
          case 'ArrowDown':
            if (isPress || event.altKey) open('first');
            else handled = false;
            break;
          case 'ArrowUp':
            if (isPress || event.altKey) open('last');
            else handled = false;
            break;
          default:
            handled = false;
        }
        if (handled) event.preventDefault();
      },
    } satisfies JSX.ButtonHTMLAttributes<HTMLButtonElement>,
    menuProps: {
      id: props.menuId,
      'aria-labelledby': props.triggerId,
      autoFocus: (props.focusStrategy ?? true) as boolean | MenuFocusStrategy,
      onClose: () => props.onOpenChange(false),
    },
  };
}
