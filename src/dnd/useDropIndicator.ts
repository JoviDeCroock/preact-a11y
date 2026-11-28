/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject } from '../preactTypes';
import { useEffect, useState } from 'preact/hooks';
import type { CollectionKey, DropTarget } from '../collections/delegates';
import {
  useLocalizedStringFormatter,
  type LocalizedStringFormatter,
} from '../i18n/localizedStrings';
import { useId } from '../utils/useId';
import { subscribeCollectionSession } from './collectionSession';
import { DND_PACKAGE, dndStrings, type DndStringKey } from './intlStrings';
import { getKeyboardDragSession, useKeyboardDragSession } from './keyboardManager';
import {
  collectionSessionIsValid,
  getCollectionDropOperation,
  getDroppableRegistration,
  type DroppableCollectionState,
  type DroppableRegistration,
} from './useDroppableCollection';
import { useDroppableItem } from './useDroppableItem';

export interface DropIndicatorProps {
  target: DropTarget;
  activateButtonRef?: RefObject<HTMLElement>;
}

export interface DropIndicatorAria {
  dropIndicatorProps: Omit<JSX.HTMLAttributes<HTMLElement>, 'ref'> & {
    'data-preact-a11y-drop-indicator': true;
  };
  isDropTarget: boolean;
  isHidden: boolean;
}

function fallbackLabel(target: DropTarget): string {
  if (target.type === 'root') return 'Drop on collection';
  const position = target.dropPosition ?? 'on';
  return `Drop ${position} ${String(target.key)}`;
}

function localizedLabel(
  target: DropTarget,
  registration: DroppableRegistration | undefined,
  getText: (key: CollectionKey) => string,
  formatter: LocalizedStringFormatter<DndStringKey>,
): string {
  if (target.type === 'root' || target.key == null) return formatter.format('dropOnRoot');
  if ((target.dropPosition ?? 'on') === 'on') {
    return formatter.format('dropOnItem', { itemText: getText(target.key) });
  }
  const delegate = registration?.options.keyboardDelegate;
  const before =
    target.dropPosition === 'before' ? (delegate?.getKeyAbove?.(target.key) ?? null) : target.key;
  const after =
    target.dropPosition === 'after' ? (delegate?.getKeyBelow?.(target.key) ?? null) : target.key;
  if (before != null && after != null) {
    return formatter.format('insertBetween', {
      beforeItemText: getText(before),
      afterItemText: getText(after),
    });
  }
  if (before != null) return formatter.format('insertAfter', { itemText: getText(before) });
  return formatter.format('insertBefore', { itemText: getText(after!) });
}

/** Provides a keyboard-operable, conditionally exposed collection drop indicator. */
export function useDropIndicator(
  props: DropIndicatorProps,
  state: DroppableCollectionState,
  ref: RefObject<HTMLElement>,
): DropIndicatorAria {
  const [, setVersion] = useState(0);
  useEffect(() => subscribeCollectionSession(() => setVersion((value) => value + 1)), []);
  const keyboardSession = useKeyboardDragSession();
  const formatter = useLocalizedStringFormatter(dndStrings, DND_PACKAGE);
  const id = useId();
  const item = useDroppableItem(props, state, ref);
  const registration = getDroppableRegistration(state);

  let isValid = collectionSessionIsValid(registration, props.target);
  const session = keyboardSession ? getKeyboardDragSession() : undefined;
  if (!isValid && session && registration) {
    // Keyboard drags from standalone sources (no collection session) can target indicators too.
    isValid =
      getCollectionDropOperation(
        registration,
        props.target,
        session.types,
        session.allowedOperations,
      ) !== 'cancel';
  }
  const isHidden = !isValid;

  let label: string;
  let labelledBy: string | undefined;
  if (state.getTextValue) {
    label = localizedLabel(
      props.target,
      registration,
      (key) => state.getTextValue?.(key) ?? String(key),
      formatter,
    );
    const collectionId = props.target.type === 'root' ? rootId(registration) : undefined;
    if (collectionId) labelledBy = `${id} ${collectionId}`;
  } else {
    label = fallbackLabel(props.target);
  }

  return {
    dropIndicatorProps: {
      ...item.dropProps,
      id,
      role: 'button' as const,
      tabIndex: isHidden ? -1 : 0,
      'aria-roledescription': formatter.format('dropIndicator'),
      'aria-hidden': isHidden || undefined,
      'aria-label': label,
      'aria-labelledby': labelledBy,
      'data-preact-a11y-drop-indicator': true,
    },
    isDropTarget: item.isDropTarget,
    isHidden: isHidden && !item.isDropTarget,
  };
}

function rootId(registration: DroppableRegistration | undefined) {
  // Prefer the rendered id in case the consumer overrides the one in collectionProps.
  return registration?.rootRef?.current?.id || registration?.id;
}
