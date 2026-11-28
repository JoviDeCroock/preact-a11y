import type { JSX, RefObject, TargetedKeyboardEvent } from '../preactTypes';
import { useEffect, useRef } from 'preact/hooks';
import { useId } from '../utils/useId';
import type { CollectionKey, DropTarget } from '../collections/delegates';
import { getCollectionSession, markCollectionDrop } from './collectionSession';
import {
  focusKeyboardDropTarget,
  isKeyboardDragging,
  type KeyboardDropTarget,
} from './keyboardManager';
import {
  DIRECTORY_DRAG_TYPE,
  type DragTypes,
  type DropEvent,
  type DropItem,
  type DropOperation,
} from './types';
import { useDropInternal } from './useDrop';

export interface CollectionKeyboardDelegate {
  getKeyBelow?(key: CollectionKey): CollectionKey | null;
  getKeyAbove?(key: CollectionKey): CollectionKey | null;
  getKeyLeftOf?(key: CollectionKey): CollectionKey | null;
  getKeyRightOf?(key: CollectionKey): CollectionKey | null;
  getFirstKey?(): CollectionKey | null;
  getLastKey?(): CollectionKey | null;
}

export interface CollectionDropTargetDelegate {
  getDropTargetFromPoint(
    x: number,
    y: number,
    isValidDropTarget: (target: DropTarget) => boolean,
  ): DropTarget | null;
}

export interface CollectionDropOperationEvent {
  target: DropTarget;
  types: DragTypes;
  allowedOperations: DropOperation[];
  isInternal: boolean;
  draggingKeys: Set<CollectionKey>;
}

export interface DroppableCollectionState {
  collection?: object;
  target: DropTarget | null;
  isDisabled?: boolean;
  setTarget(target: DropTarget | null): void;
  isDropTarget(target: DropTarget | null): boolean;
  getDropOperation(event: CollectionDropOperationEvent): DropOperation;
  /** Optional item text, used for localized drop indicator labels such as "Insert between". */
  getTextValue?(key: CollectionKey): string;
}

export interface DroppableCollectionEventBase {
  target: DropTarget;
  x: number;
  y: number;
  dropOperation: DropOperation;
  types: DragTypes;
}

export interface DroppableCollectionDropEvent extends DropEvent {
  target: DropTarget;
}

export interface DroppableCollectionInsertDropEvent {
  items: DropItem[];
  dropOperation: DropOperation;
  target: DropTarget & { type: 'item' };
}

export interface DroppableCollectionRootDropEvent {
  items: DropItem[];
  dropOperation: DropOperation;
}

export interface DroppableCollectionItemDropEvent extends DroppableCollectionInsertDropEvent {
  isInternal: boolean;
}

export interface DroppableCollectionReorderEvent {
  keys: Set<CollectionKey>;
  dropOperation: DropOperation;
  target: DropTarget & { type: 'item' };
}

export interface DroppableCollectionOptions {
  keyboardDelegate: CollectionKeyboardDelegate;
  dropTargetDelegate: CollectionDropTargetDelegate;
  acceptedDragTypes?: 'all' | Array<string | typeof DIRECTORY_DRAG_TYPE>;
  onKeyDown?: (event: TargetedKeyboardEvent<HTMLElement>) => void;
  onDropEnter?: (event: DroppableCollectionEventBase) => void;
  onDropMove?: (event: DroppableCollectionEventBase) => void;
  onDropActivate?: (event: DroppableCollectionEventBase) => void;
  onDropExit?: (event: DroppableCollectionEventBase) => void;
  onDrop?: (event: DroppableCollectionDropEvent) => void;
  onInsert?: (event: DroppableCollectionInsertDropEvent) => void;
  onRootDrop?: (event: DroppableCollectionRootDropEvent) => void;
  onItemDrop?: (event: DroppableCollectionItemDropEvent) => void;
  onReorder?: (event: DroppableCollectionReorderEvent) => void;
  onMove?: (event: DroppableCollectionReorderEvent) => void;
  shouldAcceptItemDrop?: (target: DropTarget & { type: 'item' }, types: DragTypes) => boolean;
}

export interface DroppableCollectionResult {
  collectionProps: Omit<JSX.HTMLAttributes<HTMLElement>, 'ref'>;
}

export interface DroppableRegistration {
  options: DroppableCollectionOptions;
  state: DroppableCollectionState;
  rootRef?: RefObject<HTMLElement>;
  id?: string;
}

const registrations = new WeakMap<DroppableCollectionState, DroppableRegistration>();
const activeTargets = new WeakMap<DroppableCollectionState, DropTarget | null>();
const ROOT_TARGET: DropTarget = { type: 'root' };

export function getDroppableTarget(state: DroppableCollectionState) {
  return activeTargets.has(state) ? (activeTargets.get(state) ?? null) : state.target;
}

export function setDroppableTarget(state: DroppableCollectionState, target: DropTarget | null) {
  activeTargets.set(state, target);
  state.setTarget(target);
}

function token(state: DroppableCollectionState): object {
  return state.collection ?? state;
}

function details(
  state: DroppableCollectionState,
  target: DropTarget,
  types: DragTypes,
  allowed: DropOperation[],
) {
  const session = getCollectionSession();
  return {
    target,
    types,
    allowedOperations: allowed,
    isInternal: session?.source === token(state),
    draggingKeys: session?.keys ?? new Set<CollectionKey>(),
  };
}

function accepts(options: DroppableCollectionOptions, types: DragTypes) {
  if (!options.acceptedDragTypes || options.acceptedDragTypes === 'all') return true;
  return options.acceptedDragTypes.some((type) => types.has(type));
}

export function getCollectionDropOperation(
  registration: DroppableRegistration,
  target: DropTarget,
  types: DragTypes,
  allowed: DropOperation[],
): DropOperation {
  const { options, state } = registration;
  if (state.isDisabled || !accepts(options, types)) return 'cancel';
  if (
    target.type === 'item' &&
    target.dropPosition === 'on' &&
    options.shouldAcceptItemDrop &&
    !options.shouldAcceptItemDrop(target as DropTarget & { type: 'item' }, types)
  ) {
    return 'cancel';
  }
  const operation = state.getDropOperation(details(state, target, types, allowed));
  return operation === 'cancel' || allowed.includes(operation) ? operation : 'cancel';
}

function collectionEvent(
  event: Omit<DroppableCollectionEventBase, 'target'>,
  target: DropTarget,
): DroppableCollectionEventBase {
  return { ...event, target };
}

export function dispatchCollectionDrop(
  registration: DroppableRegistration,
  target: DropTarget,
  event: DropEvent,
) {
  const { options, state } = registration;
  const session = getCollectionSession();
  const isInternal = session?.source === token(state);
  markCollectionDrop(token(state));
  const dropEvent = { ...event, target };
  if (options.onDrop) {
    options.onDrop(dropEvent);
    return;
  }
  if (target.type === 'root') {
    options.onRootDrop?.({ items: event.items, dropOperation: event.dropOperation });
    return;
  }

  const itemTarget = target as DropTarget & { type: 'item' };
  if (isInternal && options.onMove) {
    options.onMove({
      keys: session?.keys ?? new Set(),
      dropOperation: event.dropOperation,
      target: itemTarget,
    });
  } else if (isInternal && itemTarget.dropPosition !== 'on' && options.onReorder) {
    options.onReorder({
      keys: session?.keys ?? new Set(),
      dropOperation: event.dropOperation,
      target: itemTarget,
    });
  } else if (itemTarget.dropPosition === 'on') {
    options.onItemDrop?.({
      items: event.items,
      dropOperation: event.dropOperation,
      target: itemTarget,
      isInternal,
    });
  } else {
    options.onInsert?.({
      items: event.items,
      dropOperation: event.dropOperation,
      target: itemTarget,
    });
  }
}

export function getDroppableRegistration(state: DroppableCollectionState) {
  return registrations.get(state);
}

export function collectionSessionIsValid(
  registration: DroppableRegistration | undefined,
  target: DropTarget,
) {
  const session = getCollectionSession();
  return !!(
    registration &&
    session &&
    getCollectionDropOperation(registration, target, session.types, session.allowedOperations) !==
      'cancel'
  );
}

type Position = NonNullable<DropTarget['dropPosition']>;
const POSITIONS: Position[] = ['before', 'on', 'after'];

function sameTarget(left: DropTarget, right: DropTarget) {
  return (
    left.type === right.type &&
    left.key === right.key &&
    (left.dropPosition ?? 'on') === (right.dropPosition ?? 'on')
  );
}

function collectionTarget(target: KeyboardDropTarget, state: DroppableCollectionState) {
  const info = target.collection;
  return info?.state === state ? (info.target as DropTarget) : undefined;
}

/** Focuses the first valid registered drop position for `key`, in the given position order. */
function focusPosition(
  state: DroppableCollectionState,
  key: CollectionKey,
  positions: Position[],
  from?: DropTarget,
) {
  for (const position of positions) {
    const focused = focusKeyboardDropTarget((candidate) => {
      const target = collectionTarget(candidate, state);
      return (
        target?.type === 'item' &&
        target.key === key &&
        (target.dropPosition ?? 'on') === position &&
        !(from && sameTarget(from, target))
      );
    });
    if (focused) return true;
  }
  return false;
}

/**
 * Moves a keyboard drag session between drop positions of a collection, following the
 * consumer's keyboard delegate. Returns false to fall back to cycling standalone targets.
 */
export function navigateCollectionDropTarget(
  state: DroppableCollectionState,
  from: DropTarget,
  event: KeyboardEvent,
): boolean {
  const registration = registrations.get(state);
  if (!registration) return false;
  const delegate = registration.options.keyboardDelegate;
  const forward = [...POSITIONS];
  const backward: Position[] = ['after', 'on', 'before'];

  const first = () => delegate.getFirstKey?.() ?? null;
  const last = () => delegate.getLastKey?.() ?? null;
  const moveAcross = (
    step: ((key: CollectionKey) => CollectionKey | null) | undefined,
    order: Position[],
  ) => {
    if (!step) return false;
    if (from.type !== 'item' || from.key == null) {
      const start = order === forward ? first() : last();
      return start != null && focusPosition(state, start, order);
    }
    const position = from.dropPosition ?? 'on';
    // Later (or earlier) positions on the same item come first.
    const rest = order.slice(order.indexOf(position) + 1);
    if (rest.length && focusPosition(state, from.key, rest, from)) return true;
    let key: CollectionKey | null = from.key;
    for (let guard = 0; guard < 1000; guard++) {
      key = step(key);
      if (key == null) return false;
      // "after A" and "before B" are the same gap; skip the duplicate stop when possible.
      const skip = order === forward ? position === 'after' : position === 'before';
      const preferred = skip ? order.slice(1) : order;
      if (focusPosition(state, key, preferred) || focusPosition(state, key, order)) return true;
    }
    return false;
  };

  switch (event.key) {
    case 'ArrowDown':
      return moveAcross(delegate.getKeyBelow?.bind(delegate), forward);
    case 'ArrowUp':
      return moveAcross(delegate.getKeyAbove?.bind(delegate), backward);
    case 'ArrowRight':
      return moveAcross(delegate.getKeyRightOf?.bind(delegate), forward);
    case 'ArrowLeft':
      return moveAcross(delegate.getKeyLeftOf?.bind(delegate), backward);
    case 'Home': {
      const key = first();
      return key != null && focusPosition(state, key, forward);
    }
    case 'End': {
      const key = last();
      return key != null && focusPosition(state, key, backward);
    }
    default:
      return false;
  }
}

/** Adds root-level pointer and keyboard drop behavior to a controlled collection. */
export function useDroppableCollection(
  options: DroppableCollectionOptions,
  state: DroppableCollectionState,
  ref: RefObject<HTMLElement>,
): DroppableCollectionResult {
  const registrationRef = useRef<DroppableRegistration>({ options, state });
  registrationRef.current.options = options;
  registrationRef.current.state = state;
  registrationRef.current.rootRef = ref;
  const id = useId();
  registrationRef.current.id = id;
  const registration = registrationRef.current;
  registrations.set(state, registration);
  activeTargets.set(state, state.target);

  const targetFor = (types: DragTypes, allowed: DropOperation[], x: number, y: number) => {
    const target =
      options.dropTargetDelegate.getDropTargetFromPoint(
        x,
        y,
        (candidate) =>
          getCollectionDropOperation(registration, candidate, types, allowed) !== 'cancel',
      ) ?? ROOT_TARGET;
    if (!sameTargetOrNull(getDroppableTarget(state), target)) setDroppableTarget(state, target);
    return target;
  };

  const drop = useDropInternal(
    {
      ref,
      isDisabled: state.isDisabled,
      getDropOperationForPoint(types, allowed, x, y) {
        return getCollectionDropOperation(
          registration,
          targetFor(types, allowed, x, y),
          types,
          allowed,
        );
      },
      onDropEnter(event) {
        if (isKeyboardDragging()) setDroppableTarget(state, ROOT_TARGET);
        options.onDropEnter?.(collectionEvent(event, getDroppableTarget(state) ?? ROOT_TARGET));
      },
      onDropMove(event) {
        options.onDropMove?.(collectionEvent(event, getDroppableTarget(state) ?? ROOT_TARGET));
      },
      onDropActivate(event) {
        options.onDropActivate?.(collectionEvent(event, getDroppableTarget(state) ?? ROOT_TARGET));
      },
      onDropExit(event) {
        options.onDropExit?.(collectionEvent(event, getDroppableTarget(state) ?? ROOT_TARGET));
        setDroppableTarget(state, null);
      },
      onDrop(event) {
        const target = isKeyboardDragging()
          ? ROOT_TARGET
          : (getDroppableTarget(state) ?? ROOT_TARGET);
        dispatchCollectionDrop(registration, target, event);
        setDroppableTarget(state, null);
      },
    },
    {
      getOperation: (types, allowed) =>
        getCollectionDropOperation(registration, ROOT_TARGET, types, allowed),
      collection: { state, target: ROOT_TARGET },
      onKeyDown: (event) => navigateCollectionDropTarget(state, ROOT_TARGET, event),
    },
  );

  useEffect(
    () => () => {
      if (registrations.get(state) === registration) registrations.delete(state);
      activeTargets.delete(state);
    },
    [state],
  );

  return {
    collectionProps: {
      ...drop.dropProps,
      id,
      onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
        options.onKeyDown?.(event);
      },
    },
  };
}

function sameTargetOrNull(left: DropTarget | null, right: DropTarget) {
  return !!left && sameTarget(left, right);
}
