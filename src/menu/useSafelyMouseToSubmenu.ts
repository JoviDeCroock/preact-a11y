/*
 * Copyright 2023 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { useEffect, useRef } from 'preact/hooks';
import type { RefObject } from '../preactTypes';

export interface SafelyMouseToSubmenuOptions {
  menuRef: RefObject<HTMLElement>;
  submenuRef: RefObject<HTMLElement>;
  isOpen: boolean;
  isDisabled?: boolean;
}

const ALLOWED_INVALID_MOVEMENTS = 2;
const THROTTLE_TIME = 50;
const TIMEOUT_TIME = 1000;
const ANGLE_PADDING = 0.2617993877991494; // π / 12 (15°), a literal so bundlers can drop it

/**
 * While the pointer moves from a submenu trigger towards its open submenu, disables pointer
 * events on the parent menu so crossing sibling items does not move focus or close the submenu.
 */
export function useSafelyMouseToSubmenu(options: SafelyMouseToSubmenuOptions): void {
  const { menuRef, submenuRef, isOpen, isDisabled } = options;

  const prevPointerPos = useRef<{ x: number; y: number } | undefined>(undefined);
  const lastProcessedTime = useRef(0);
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const autoCloseTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const submenuSide = useRef<'left' | 'right' | undefined>(undefined);
  const movements = useRef(ALLOWED_INVALID_MOVEMENTS);

  useEffect(() => {
    const menu = menuRef.current;
    const submenu = submenuRef.current;

    function setPreventPointerEvents(prevent: boolean) {
      if (menu) menu.style.pointerEvents = prevent ? 'none' : '';
      // The submenu may be rendered inside the parent menu element; keep it interactive.
      if (submenuRef.current) submenuRef.current.style.pointerEvents = prevent ? 'auto' : '';
    }

    function reset() {
      setPreventPointerEvents(false);
      movements.current = ALLOWED_INVALID_MOVEMENTS;
      prevPointerPos.current = undefined;
    }

    if (isDisabled || !isOpen || !menu || !submenu) {
      reset();
      return;
    }
    const submenuRect = submenu.getBoundingClientRect();
    submenuSide.current = undefined;

    function onPointerMove(event: PointerEvent) {
      if (event.pointerType === 'touch' || event.pointerType === 'pen' || !menu) return;
      const now = Date.now();
      if (now - lastProcessedTime.current < THROTTLE_TIME) return;
      clearTimeout(timeout.current);
      clearTimeout(autoCloseTimeout.current);

      const { clientX: mouseX, clientY: mouseY } = event;
      if (!prevPointerPos.current) {
        prevPointerPos.current = { x: mouseX, y: mouseY };
        return;
      }
      submenuSide.current ??= mouseX > submenuRect.right ? 'left' : 'right';

      const menuRect = menu.getBoundingClientRect();
      if (
        mouseX < menuRect.left ||
        mouseX > menuRect.right ||
        mouseY < menuRect.top ||
        mouseY > menuRect.bottom
      ) {
        reset();
        return;
      }

      // Compare the pointer's direction with the angles to the submenu's top and bottom corners.
      const { x: prevX, y: prevY } = prevPointerPos.current;
      const toSubmenuX =
        submenuSide.current === 'right' ? submenuRect.left - prevX : prevX - submenuRect.right;
      const angleTop = Math.atan2(prevY - submenuRect.top, toSubmenuX) + ANGLE_PADDING;
      const angleBottom = Math.atan2(prevY - submenuRect.bottom, toSubmenuX) - ANGLE_PADDING;
      const anglePointer = Math.atan2(
        prevY - mouseY,
        submenuSide.current === 'left' ? -(mouseX - prevX) : mouseX - prevX,
      );
      const isMovingTowardsSubmenu = anglePointer < angleTop && anglePointer > angleBottom;

      movements.current = isMovingTowardsSubmenu
        ? Math.min(movements.current + 1, ALLOWED_INVALID_MOVEMENTS)
        : Math.max(movements.current - 1, 0);
      setPreventPointerEvents(movements.current >= ALLOWED_INVALID_MOVEMENTS);

      lastProcessedTime.current = now;
      prevPointerPos.current = { x: mouseX, y: mouseY };

      if (isMovingTowardsSubmenu) {
        // If the pointer stops before reaching the submenu, re-enable the item under it.
        timeout.current = setTimeout(() => {
          reset();
          autoCloseTimeout.current = setTimeout(() => {
            const target = document.elementFromPoint?.(mouseX, mouseY);
            if (target && menu.contains(target)) {
              for (const type of ['pointerover', 'pointermove']) {
                target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
              }
            }
          }, 100);
        }, TIMEOUT_TIME);
      }
    }

    window.addEventListener('pointermove', onPointerMove);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      clearTimeout(timeout.current);
      clearTimeout(autoCloseTimeout.current);
      reset();
    };
  }, [isDisabled, isOpen, menuRef, submenuRef]);
}
