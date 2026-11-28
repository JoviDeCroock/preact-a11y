/*
 * Copyright 2023 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type {
  JSX,
  RefObject,
  TargetedKeyboardEvent,
  TargetedMouseEvent,
  TargetedPointerEvent,
} from '../preactTypes';
import { useEffect, useRef } from 'preact/hooks';
import { useLocale } from '../i18n/I18nProvider';
import { useId } from '../utils/useId';
import { useSafelyMouseToSubmenu } from './useSafelyMouseToSubmenu';

export type SubmenuFocusStrategy = 'first' | 'last';

/** Minimal controlled state contract; no state-management package is required. */
export interface SubmenuTriggerState {
  isOpen: boolean;
  focusStrategy?: SubmenuFocusStrategy | null;
  submenuLevel?: number;
  open(strategy?: SubmenuFocusStrategy): void;
  close(): void;
  closeAll?(): void;
}

export interface AriaSubmenuTriggerProps {
  parentMenuRef: RefObject<HTMLElement>;
  submenuRef: RefObject<HTMLElement>;
  isDisabled?: boolean;
  type?: 'dialog' | 'menu';
  /** Hover delay in milliseconds before the submenu opens. @default 200 */
  delay?: number;
  shouldUseVirtualFocus?: boolean;
  triggerId?: string;
  submenuId?: string;
}

export interface SubmenuTriggerAria {
  submenuTriggerProps: JSX.HTMLAttributes<HTMLElement>;
  submenuProps: Omit<JSX.HTMLAttributes<HTMLElement>, 'autoFocus'> & {
    autoFocus?: SubmenuFocusStrategy;
    submenuLevel: number;
    onClose?: () => void;
  };
  popoverProps: {
    disableFocusManagement: true;
    isNonModal: true;
    shouldCloseOnInteractOutside(target: Element): boolean;
  };
}

function contains(parent: Element | null | undefined, target: EventTarget | null) {
  return !!parent && target instanceof Node && parent.contains(target);
}

export function useSubmenuTrigger(
  props: AriaSubmenuTriggerProps,
  state: SubmenuTriggerState,
  ref: RefObject<HTMLElement>,
): SubmenuTriggerAria {
  const {
    delay = 200,
    isDisabled,
    parentMenuRef,
    shouldUseVirtualFocus,
    submenuRef,
    type = 'menu',
  } = props;
  const triggerId = useId(props.triggerId);
  const submenuId = useId(props.submenuId);
  const { direction } = useLocale();
  const openTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stateRef = useRef(state);
  stateRef.current = state;

  function cancelOpen() {
    if (openTimer.current !== undefined) clearTimeout(openTimer.current);
    openTimer.current = undefined;
  }

  function open(strategy?: SubmenuFocusStrategy) {
    if (isDisabled) return;
    cancelOpen();
    stateRef.current.open(strategy);
    // Keyboard opens move focus into the submenu; hover opens leave focus in the parent.
    if (strategy && !shouldUseVirtualFocus && type === 'menu') {
      queueMicrotask(() => submenuRef.current?.focus());
    }
  }

  function close(restoreFocus = false) {
    cancelOpen();
    stateRef.current.close();
    if (restoreFocus && !shouldUseVirtualFocus) {
      queueMicrotask(() => {
        const trigger = ref.current;
        trigger?.focus();
        // Menus that use aria-activedescendant keep focus on the menu, not the item.
        if (!trigger || trigger.ownerDocument.activeElement !== trigger) {
          parentMenuRef.current?.focus();
        }
      });
    }
  }

  useEffect(() => {
    const parentMenu = parentMenuRef.current;
    function onFocusIn(event: FocusEvent) {
      const target = event.target;
      if (
        stateRef.current.isOpen &&
        contains(parentMenu, target) &&
        target !== ref.current &&
        target !== parentMenu &&
        !contains(submenuRef.current, target)
      ) {
        close();
      }
    }
    parentMenu?.addEventListener('focusin', onFocusIn);
    return () => parentMenu?.removeEventListener('focusin', onFocusIn);
  }, [parentMenuRef, ref, submenuRef]);

  useEffect(() => cancelOpen, []);

  useSafelyMouseToSubmenu({
    menuRef: parentMenuRef,
    submenuRef,
    isOpen: state.isOpen,
    isDisabled,
  });

  const openKey = direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
  const closeKey = direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft';

  return {
    submenuTriggerProps: {
      id: triggerId,
      'aria-controls': state.isOpen ? submenuId : undefined,
      'aria-expanded': state.isOpen,
      'aria-haspopup': isDisabled ? undefined : type,
      'aria-disabled': isDisabled || undefined,
      onClick(event: TargetedMouseEvent<HTMLElement>) {
        if (isDisabled) return;
        // Pointer presses open the submenu; virtual clicks also move focus into it.
        open(event.detail === 0 ? 'first' : undefined);
      },
      onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
        if (isDisabled) return;
        if (event.key === openKey || event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          open('first');
        } else if (event.key === closeKey && state.isOpen) {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      },
      onpointerenter(event: TargetedPointerEvent<HTMLElement>) {
        if (isDisabled || event.pointerType === 'touch' || state.isOpen || openTimer.current) {
          return;
        }
        openTimer.current = setTimeout(() => {
          openTimer.current = undefined;
          open();
        }, delay);
      },
      onpointerleave(event: TargetedPointerEvent<HTMLElement>) {
        if (event.pointerType !== 'touch') cancelOpen();
      },
    },
    submenuProps: {
      id: submenuId,
      'aria-labelledby': triggerId,
      autoFocus: state.focusStrategy ?? undefined,
      submenuLevel: state.submenuLevel ?? 1,
      onClose: state.closeAll,
      onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
        if (event.key !== closeKey && event.key !== 'Escape') return;
        if (!contains(submenuRef.current, event.target) && event.target !== submenuRef.current) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        close(true);
      },
    },
    popoverProps: {
      disableFocusManagement: true,
      isNonModal: true,
      shouldCloseOnInteractOutside(target: Element) {
        return target !== ref.current;
      },
    },
  };
}
