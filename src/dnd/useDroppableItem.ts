import type { JSX, RefObject } from '../preactTypes';
import type { DropTarget } from '../collections/delegates';
import { useDropInternal } from './useDrop';
import {
  dispatchCollectionDrop,
  getCollectionDropOperation,
  getDroppableTarget,
  getDroppableRegistration,
  navigateCollectionDropTarget,
  setDroppableTarget,
  type DroppableCollectionEventBase,
  type DroppableCollectionState,
} from './useDroppableCollection';

export interface DroppableItemOptions {
  target: DropTarget;
  activateButtonRef?: RefObject<HTMLElement>;
}

export interface DroppableItemResult {
  dropProps: Omit<JSX.HTMLAttributes<HTMLElement>, 'ref'> & {
    'data-drop-key'?: string;
    'data-drop-position'?: string;
  };
  isDropTarget: boolean;
}

function withTarget(
  event: Omit<DroppableCollectionEventBase, 'target'>,
  target: DropTarget,
): DroppableCollectionEventBase {
  return { ...event, target };
}

/** Adds fixed-target drop semantics to an item inside a registered droppable collection. */
export function useDroppableItem(
  options: DroppableItemOptions,
  state: DroppableCollectionState,
  ref: RefObject<HTMLElement>,
): DroppableItemResult {
  const registration = getDroppableRegistration(state);
  const drop = useDropInternal(
    {
      ref,
      isDisabled: state.isDisabled || !registration,
      getDropOperation(types, allowed) {
        const current = getDroppableRegistration(state);
        if (!current) return 'cancel';
        return getCollectionDropOperation(current, options.target, types, allowed);
      },
      onDropEnter(event) {
        setDroppableTarget(state, options.target);
        getDroppableRegistration(state)?.options.onDropEnter?.(withTarget(event, options.target));
      },
      onDropMove(event) {
        getDroppableRegistration(state)?.options.onDropMove?.(withTarget(event, options.target));
      },
      onDropActivate(event) {
        getDroppableRegistration(state)?.options.onDropActivate?.(
          withTarget(event, options.target),
        );
      },
      onDropExit(event) {
        getDroppableRegistration(state)?.options.onDropExit?.(withTarget(event, options.target));
        if (state.isDropTarget(options.target) || getDroppableTarget(state) === options.target) {
          setDroppableTarget(state, null);
        }
      },
      onDrop(event) {
        const current = getDroppableRegistration(state);
        if (current) dispatchCollectionDrop(current, options.target, event);
        setDroppableTarget(state, null);
      },
    },
    {
      collection: { state, target: options.target },
      activateButtonRef: options.activateButtonRef,
      onKeyDown: (event) => navigateCollectionDropTarget(state, options.target, event),
    },
  );

  return {
    dropProps: {
      ...drop.dropProps,
      tabIndex: undefined,
      'data-drop-key': options.target.type === 'item' ? String(options.target.key) : undefined,
      'data-drop-position': options.target.dropPosition,
    },
    isDropTarget:
      drop.isDropTarget ||
      state.isDropTarget(options.target) ||
      getDroppableTarget(state) === options.target,
  };
}
