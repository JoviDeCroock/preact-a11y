/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';

export interface TooltipTriggerStateProps {
  /** Whether the tooltip is open (controlled). */
  isOpen?: boolean;
  /** Whether the tooltip is open by default (uncontrolled). */
  defaultOpen?: boolean;
  /** Handler that is called when the open state changes. */
  onOpenChange?: (isOpen: boolean) => void;
  /** The delay time for the tooltip to show up. @default 1500 */
  delay?: number;
  /** The delay time for the tooltip to close. @default 500 */
  closeDelay?: number;
}

export interface TooltipTriggerState {
  /** Whether the tooltip is currently showing. */
  isOpen: boolean;
  /** Whether the current open/close transition should skip its animation (warm swap). */
  shouldSkipAnimation: boolean;
  /** Shows the tooltip. By default after a delay unless `immediate` is true. */
  open(immediate?: boolean): void;
  /** Hides the tooltip. By default after `closeDelay` unless `immediate` is true. */
  close(immediate?: boolean): void;
}

export const TOOLTIP_DELAY = 1500;
export const TOOLTIP_COOLDOWN = 500;

type HideTooltip = (immediate?: boolean, instant?: boolean) => void;

const tooltips: Record<string, HideTooltip> = {};
let tooltipId = 0;
let globalWarmedUp = false;
let globalWarmUpTimeout: ReturnType<typeof setTimeout> | null = null;
// The tooltip whose pending warmup `globalWarmUpTimeout` will open.
let globalWarmUpOwner: string | null = null;
let globalCooldownTimeout: ReturnType<typeof setTimeout> | null = null;

/** @private Resets the shared warmup/cooldown state. Intended for tests. */
export function UNSAFE_resetTooltipWarmup() {
  if (globalWarmUpTimeout) clearTimeout(globalWarmUpTimeout);
  if (globalCooldownTimeout) clearTimeout(globalCooldownTimeout);
  globalWarmUpTimeout = null;
  globalWarmUpOwner = null;
  globalCooldownTimeout = null;
  globalWarmedUp = false;
  for (const key of Object.keys(tooltips)) delete tooltips[key];
}

/**
 * Manages state for a tooltip trigger. Tooltips share a global warmup: once one tooltip has shown
 * after its delay, others open immediately until a cooldown passes with no tooltip open. Only one
 * tooltip is open at a time.
 */
export function useTooltipTriggerState(props: TooltipTriggerStateProps = {}): TooltipTriggerState {
  const { delay = TOOLTIP_DELAY, closeDelay = TOOLTIP_COOLDOWN } = props;
  const [uncontrolledOpen, setUncontrolledOpen] = useState(props.defaultOpen ?? false);
  const isOpen = props.isOpen ?? uncontrolledOpen;
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  const onOpenChangeRef = useRef(props.onOpenChange);
  onOpenChangeRef.current = props.onOpenChange;
  const isControlled = props.isOpen !== undefined;
  const isControlledRef = useRef(isControlled);
  isControlledRef.current = isControlled;

  const [shouldSkipAnimation, setIsInstant] = useState(false);
  const id = useMemo(() => `${++tooltipId}`, []);
  const closeTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setOpen = (next: boolean) => {
    if (isOpenRef.current === next) return;
    isOpenRef.current = next;
    if (!isControlledRef.current) setUncontrolledOpen(next);
    onOpenChangeRef.current?.(next);
  };
  const open = () => setOpen(true);
  const close = () => setOpen(false);
  const closeRef = useRef(close);
  closeRef.current = close;

  const ensureTooltipEntry = () => {
    tooltips[id] = hideTooltip;
  };

  const closeOpenTooltips = () => {
    for (const hideTooltipId in tooltips) {
      if (hideTooltipId !== id) {
        // Close other tooltips instantly since they are being replaced by this one.
        tooltips[hideTooltipId]!(true, true);
        delete tooltips[hideTooltipId];
      }
    }
  };

  const showTooltip = (instant?: boolean) => {
    if (closeTimeout.current) clearTimeout(closeTimeout.current);
    closeTimeout.current = null;
    closeOpenTooltips();
    ensureTooltipEntry();
    setIsInstant(!!instant);
    globalWarmedUp = true;
    open();
    if (globalWarmUpTimeout) {
      clearTimeout(globalWarmUpTimeout);
      globalWarmUpTimeout = null;
      globalWarmUpOwner = null;
    }
    if (globalCooldownTimeout) {
      clearTimeout(globalCooldownTimeout);
      globalCooldownTimeout = null;
    }
  };

  const hideTooltip: HideTooltip = (immediate, instant) => {
    setIsInstant(!!instant);
    if (immediate || closeDelay <= 0) {
      if (closeTimeout.current) clearTimeout(closeTimeout.current);
      closeTimeout.current = null;
      closeRef.current();
    } else if (!closeTimeout.current) {
      closeTimeout.current = setTimeout(() => {
        closeTimeout.current = null;
        closeRef.current();
      }, closeDelay);
    }

    if (globalWarmUpTimeout) {
      clearTimeout(globalWarmUpTimeout);
      globalWarmUpTimeout = null;
      globalWarmUpOwner = null;
    }
    if (globalWarmedUp) {
      if (globalCooldownTimeout) clearTimeout(globalCooldownTimeout);
      globalCooldownTimeout = setTimeout(
        () => {
          delete tooltips[id];
          globalCooldownTimeout = null;
          globalWarmedUp = false;
        },
        Math.max(TOOLTIP_COOLDOWN, closeDelay),
      );
    }
  };

  const warmupTooltip = () => {
    closeOpenTooltips();
    ensureTooltipEntry();
    if (!isOpenRef.current && !globalWarmedUp) {
      if (globalWarmUpTimeout) clearTimeout(globalWarmUpTimeout);
      globalWarmUpOwner = id;
      globalWarmUpTimeout = setTimeout(() => {
        globalWarmUpTimeout = null;
        globalWarmUpOwner = null;
        globalWarmedUp = true;
        // First tooltip in a sequence: animate in.
        showTooltip(false);
      }, delay);
    } else if (!isOpenRef.current) {
      // Already warmed up: appear instantly without an animation.
      showTooltip(true);
    }
  };

  useEffect(
    () => () => {
      if (closeTimeout.current) clearTimeout(closeTimeout.current);
      if (tooltips[id]) delete tooltips[id];
      // A pending warmup must not open a tooltip whose trigger is gone.
      if (globalWarmUpOwner === id && globalWarmUpTimeout) {
        clearTimeout(globalWarmUpTimeout);
        globalWarmUpTimeout = null;
        globalWarmUpOwner = null;
      }
    },
    [id],
  );

  return {
    isOpen,
    shouldSkipAnimation,
    open(immediate) {
      if (!immediate && delay > 0 && !closeTimeout.current) {
        warmupTooltip();
      } else {
        // Immediate opens appear instantly only if another tooltip is already warmed up.
        showTooltip(globalWarmedUp);
      }
    },
    close: hideTooltip,
  };
}
