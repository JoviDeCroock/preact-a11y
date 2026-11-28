/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type {
  JSX,
  RefObject,
  TargetedDragEvent,
  TargetedKeyboardEvent,
  TargetedMouseEvent,
  TargetedPointerEvent,
} from '../preactTypes';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useLocalizedStringFormatter } from '../i18n/localizedStrings';
import {
  dropOperationForEffect,
  effectAllowedFor,
  getGlobalDropEffect,
  setGlobalAllowedOperations,
  setGlobalDropEffect,
  writeToDataTransfer,
} from './dataTransfer';
import { DND_PACKAGE, dndStrings, type DndStringKey } from './intlStrings';
import { cancelKeyboardDrag, startKeyboardDrag } from './keyboardManager';
import {
  getDragModality,
  isVirtualClick,
  isVirtualPointerEvent,
  setDragModality,
  useDragModality,
  type DragModality,
} from './modality';
import type { DragEndEvent, DragItem, DragMoveEvent, DragStartEvent, DropOperation } from './types';
import { useDescription } from './useDescription';
import { cancelFrame, requestFrame } from '../utils/animationFrame';

export type DragPreviewRenderer = (
  items: DragItem[],
  callback: (element: HTMLElement | null, x?: number, y?: number) => void,
) => void;

export interface DragOptions {
  onDragStart?: (event: DragStartEvent) => void;
  onDragMove?: (event: DragMoveEvent) => void;
  onDragEnd?: (event: DragEndEvent) => void;
  getItems: () => DragItem[];
  preview?: RefObject<DragPreviewRenderer>;
  getAllowedDropOperations?: () => DropOperation[];
  hasDragButton?: boolean;
  isDisabled?: boolean;
}

export interface DragResult {
  dragProps: DragDOMProps;
  dragButtonProps: JSX.ButtonHTMLAttributes<HTMLButtonElement>;
  isDragging: boolean;
}

type DragDOMProps = Pick<
  JSX.HTMLAttributes<HTMLElement>,
  | 'aria-describedby'
  | 'draggable'
  | 'onClick'
  | 'onDrag'
  | 'onDragEnd'
  | 'onDragStart'
  | 'onKeyDown'
  | 'onPointerDown'
  | 'tabIndex'
>;

const MESSAGES: Record<DragModality, { start: DndStringKey; end: DndStringKey }> = {
  keyboard: { start: 'dragDescriptionKeyboard', end: 'endDragKeyboard' },
  touch: { start: 'dragDescriptionTouch', end: 'endDragTouch' },
  virtual: { start: 'dragDescriptionVirtual', end: 'endDragVirtual' },
};

const ALL_OPERATIONS: DropOperation[] = ['move', 'copy', 'link'];

/** Adds native pointer drag and an equivalent keyboard/screen-reader flow to an element. */
export function useDrag(options: DragOptions): DragResult {
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const stringFormatter = useLocalizedStringFormatter(dndStrings, DND_PACKAGE);
  const sourceRef = useRef<HTMLElement | null>(null);
  const isNativeDragging = useRef(false);
  const lastPosition = useRef({ x: 0, y: 0 });
  const pointerModality = useRef<string | null>(null);
  const frame = useRef<number | undefined>(undefined);
  const [isDragging, setDragging] = useState(false);
  const isDraggingRef = useRef(false);
  isDraggingRef.current = isDragging;

  const allowedOperations = () =>
    optionsRef.current.getAllowedDropOperations?.() ?? [...ALL_OPERATIONS];

  const startAccessibleDrag = (source: HTMLElement, modality: DragModality) => {
    if (optionsRef.current.isDisabled || isDraggingRef.current) return;
    const rect = source.getBoundingClientRect();
    sourceRef.current = source;
    isDraggingRef.current = true;
    setDragging(true);
    optionsRef.current.onDragStart?.({
      type: 'dragstart',
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2,
    });
    startKeyboardDrag({
      element: source,
      items: optionsRef.current.getItems(),
      allowedOperations: allowedOperations(),
      modality,
      formatter: stringFormatter,
      finish(operation, x, y) {
        sourceRef.current = null;
        isDraggingRef.current = false;
        setDragging(false);
        optionsRef.current.onDragEnd?.({ type: 'dragend', x, y, dropOperation: operation });
      },
    });
  };

  useEffect(
    () => () => {
      if (frame.current !== undefined) cancelFrame(frame.current);
      const source = sourceRef.current;
      if (source && cancelKeyboardDrag(source)) return;
      // The browser never fires dragend to a source that unmounts mid-drag (Preact runs effect
      // cleanups before detaching the DOM, so the node may still be connected here).
      if (isNativeDragging.current) {
        isNativeDragging.current = false;
        optionsRef.current.onDragEnd?.({
          type: 'dragend',
          x: 0,
          y: 0,
          dropOperation: dropOperationForEffect(getGlobalDropEffect()),
        });
        setGlobalAllowedOperations(undefined);
        setGlobalDropEffect(undefined);
      }
    },
    [],
  );

  const modality = useDragModality();
  const message = MESSAGES[modality][isDragging ? 'end' : 'start'];
  const descriptionProps = useDescription(
    options.isDisabled ? undefined : stringFormatter.format(message),
  );

  if (options.isDisabled) {
    return { dragProps: { draggable: false }, dragButtonProps: { disabled: true }, isDragging };
  }

  const dragProps: DragDOMProps = {
    draggable: true,
    onDragStart(event: TargetedDragEvent<HTMLElement>) {
      if (event.defaultPrevented) return;
      if (optionsRef.current.isDisabled || !event.dataTransfer) {
        event.preventDefault();
        return;
      }
      event.stopPropagation();
      // Android TalkBack fires a native dragstart for a long press; use the accessible flow.
      if (pointerModality.current === 'virtual') {
        event.preventDefault();
        pointerModality.current = null;
        startAccessibleDrag(event.currentTarget, 'virtual');
        return;
      }
      optionsRef.current.onDragStart?.({ type: 'dragstart', x: event.clientX, y: event.clientY });
      const items = optionsRef.current.getItems();
      event.dataTransfer.clearData?.();
      writeToDataTransfer(event.dataTransfer, items);
      const allowed = allowedOperations();
      setGlobalAllowedOperations(allowed);
      setGlobalDropEffect(undefined);
      event.dataTransfer.effectAllowed = effectAllowedFor(allowed);

      const currentTarget = event.currentTarget;
      const dataTransfer = event.dataTransfer;
      const { clientX, clientY } = event;
      optionsRef.current.preview?.current?.(items, (element, userX, userY) => {
        if (!element) return;
        const size = element.getBoundingClientRect();
        const rect = currentTarget.getBoundingClientRect();
        // Keep the preview under the pointer, centring it when the pointer is outside of it.
        let x = clientX - rect.x;
        let y = clientY - rect.y;
        if (x > size.width || y > size.height) {
          x = size.width / 2;
          y = size.height / 2;
        }
        if (typeof userX === 'number' && typeof userY === 'number') {
          x = userX;
          y = userY;
        }
        x = Math.max(0, Math.min(x, size.width));
        y = Math.max(0, Math.min(y, size.height));
        // Odd heights produce a blurry preview in some browsers.
        element.style.height = `${2 * Math.round(size.height / 2)}px`;
        dataTransfer.setDragImage(element, x, y);
      });

      sourceRef.current = currentTarget;
      isNativeDragging.current = true;
      lastPosition.current = { x: clientX, y: clientY };
      // Defer the state change so the browser snapshots the drag image without dragging styles.
      frame.current = requestFrame(() => {
        frame.current = undefined;
        if (isNativeDragging.current) setDragging(true);
      });
    },
    onDrag(event: TargetedDragEvent<HTMLElement>) {
      event.stopPropagation();
      if (event.clientX === lastPosition.current.x && event.clientY === lastPosition.current.y) {
        return;
      }
      lastPosition.current = { x: event.clientX, y: event.clientY };
      optionsRef.current.onDragMove?.({ type: 'dragmove', x: event.clientX, y: event.clientY });
    },
    onDragEnd(event: TargetedDragEvent<HTMLElement>) {
      event.stopPropagation();
      if (frame.current !== undefined) cancelFrame(frame.current);
      frame.current = undefined;
      isNativeDragging.current = false;
      setDragging(false);
      sourceRef.current = null;
      // Some browsers report a wrong dropEffect in dragend; prefer the one useDrop accepted.
      const globalEffect = getGlobalDropEffect();
      optionsRef.current.onDragEnd?.({
        type: 'dragend',
        x: event.clientX,
        y: event.clientY,
        dropOperation: dropOperationForEffect(globalEffect ?? event.dataTransfer?.dropEffect),
      });
      setGlobalAllowedOperations(undefined);
      setGlobalDropEffect(undefined);
    },
  };

  if (!options.hasDragButton) {
    Object.assign(dragProps, descriptionProps);
    dragProps.tabIndex = 0;
    dragProps.onPointerDown = (event: TargetedPointerEvent<HTMLElement>) => {
      pointerModality.current = isVirtualPointerEvent(event) ? 'virtual' : event.pointerType;
    };
    dragProps.onKeyDown = (event: TargetedKeyboardEvent<HTMLElement>) => {
      if (event.key !== 'Enter' || event.target !== event.currentTarget) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      setDragModality('keyboard');
      startAccessibleDrag(event.currentTarget, 'keyboard');
    };
    dragProps.onClick = (event: TargetedMouseEvent<HTMLElement>) => {
      if (!isVirtualClick(event) && pointerModality.current !== 'virtual') return;
      pointerModality.current = null;
      event.preventDefault();
      event.stopPropagation();
      startAccessibleDrag(event.currentTarget, getDragModality());
    };
  }

  return {
    dragProps,
    dragButtonProps: options.hasDragButton
      ? {
          ...descriptionProps,
          'aria-label': isDragging ? 'Dragging' : 'Drag',
          type: 'button',
          onClick: (event: TargetedMouseEvent<HTMLButtonElement>) => {
            // Mouse clicks do nothing; keyboard activation and screen reader clicks start a drag.
            if (!isVirtualClick(event) && pointerModality.current !== 'virtual') return;
            startAccessibleDrag(event.currentTarget, getDragModality());
          },
          onPointerDown: (event: TargetedPointerEvent<HTMLButtonElement>) => {
            pointerModality.current = isVirtualPointerEvent(event) ? 'virtual' : event.pointerType;
          },
        }
      : {},
    isDragging,
  };
}
