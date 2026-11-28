/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX } from '../preactTypes';
import type { CollectionKey } from '../collections/delegates';
import { useLocalizedStringFormatter } from '../i18n/localizedStrings';
import { finishCollectionSession, startCollectionSession } from './collectionSession';
import { DND_PACKAGE, dndStrings, type DndStringKey } from './intlStrings';
import { useDragModality, type DragModality } from './modality';
import { useDescription } from './useDescription';
import { useDrag } from './useDrag';
import type { DraggableCollectionState } from './useDraggableCollection';

export interface DraggableItemProps {
  key: CollectionKey;
  hasDragButton?: boolean;
  hasAction?: boolean;
}

export interface DraggableItemResult {
  dragProps: Omit<JSX.HTMLAttributes<HTMLElement>, 'ref'>;
  dragButtonProps: JSX.ButtonHTMLAttributes<HTMLButtonElement>;
  isDragging: boolean;
}

const MESSAGES: Record<DragModality, { selected: DndStringKey; notSelected: DndStringKey }> = {
  keyboard: { selected: 'dragSelectedKeyboard', notSelected: 'dragDescriptionKeyboard' },
  touch: { selected: 'dragSelectedLongPress', notSelected: 'dragDescriptionLongPress' },
  virtual: { selected: 'dragDescriptionVirtual', notSelected: 'dragDescriptionVirtual' },
};

/** Connects an item key to a consumer-owned draggable collection state. */
export function useDraggableItem(
  props: DraggableItemProps,
  state: DraggableCollectionState,
): DraggableItemResult {
  const formatter = useLocalizedStringFormatter(dndStrings, DND_PACKAGE);
  const modality = useDragModality();
  const keysForDrag = () => state.getKeysForDrag(props.key);
  const allowedOperations = () =>
    state.getAllowedDropOperations?.() ?? (['move', 'copy', 'link'] as const);
  const drag = useDrag({
    isDisabled: state.isDisabled,
    hasDragButton: props.hasDragButton,
    preview: state.preview,
    getItems: () => state.getItems(props.key),
    getAllowedDropOperations: () => [...allowedOperations()],
    onDragStart(event) {
      const keys = keysForDrag();
      startCollectionSession(state.collection ?? state, keys, state.getItems(props.key), [
        ...allowedOperations(),
      ]);
      state.startDrag(props.key, { ...event, keys });
    },
    onDragMove(event) {
      state.moveDrag({ ...event, keys: keysForDrag() });
    },
    onDragEnd(event) {
      const session = finishCollectionSession();
      state.endDrag({
        ...event,
        keys: session?.keys ?? keysForDrag(),
        isInternal: event.dropOperation !== 'cancel' && (session?.isInternal ?? false),
      });
    },
  });

  const count = state.isDisabled ? 0 : keysForDrag().size;
  const isMultiple = count > 1;
  let description: string | undefined;
  let buttonLabel: string | undefined;
  if (!props.hasDragButton) {
    let key = MESSAGES[modality][isMultiple ? 'selected' : 'notSelected'];
    if (props.hasAction && modality === 'keyboard') key = `${key}Alt` as DndStringKey;
    description = drag.isDragging
      ? undefined
      : isMultiple
        ? formatter.format(key, { count })
        : formatter.format(key);
  } else if (isMultiple) {
    buttonLabel = formatter.format('dragSelectedItems', { count });
  } else if (state.getTextValue) {
    buttonLabel = formatter.format('dragItem', { itemText: state.getTextValue(props.key) });
  }
  const descriptionProps = useDescription(state.isDisabled ? undefined : description);

  const dragProps: DraggableItemResult['dragProps'] = { ...drag.dragProps };
  if (description) dragProps['aria-describedby'] = descriptionProps['aria-describedby'];
  if (props.hasAction && !props.hasDragButton) {
    // Enter and screen reader clicks perform the item action; Alt + Enter starts a drag.
    const onKeyDown = dragProps.onKeyDown;
    dragProps.onKeyDown = (event) => {
      if (event.altKey) onKeyDown?.(event);
    };
    delete dragProps.onClick;
    if (modality === 'touch') delete dragProps['aria-describedby'];
  }

  const dragButtonProps = { ...drag.dragButtonProps };
  if (buttonLabel) dragButtonProps['aria-label'] = buttonLabel;
  return { ...drag, dragProps, dragButtonProps };
}
