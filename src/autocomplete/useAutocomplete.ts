import type {
  JSX,
  RefObject,
  TargetedEvent,
  TargetedFocusEvent,
  TargetedKeyboardEvent,
  TargetedMouseEvent,
  TargetedPointerEvent,
} from '../preactTypes';
import { useCallback, useLayoutEffect, useRef } from 'preact/hooks';
import { useId } from '../utils/useId';

export interface AutocompleteNode {
  id: string;
  textValue?: string;
  [key: string]: unknown;
}

/** Consumer-owned state contract for autocomplete behavior. */
export interface AutocompleteState {
  inputValue: string;
  focusedNodeId: string | null;
  setInputValue(value: string): void;
  setFocusedNodeId(id: string | null): void;
}

export interface AriaAutocompleteProps {
  inputRef: RefObject<HTMLInputElement | HTMLTextAreaElement>;
  collectionRef: RefObject<HTMLElement>;
  filter?: (textValue: string, inputValue: string, node: AutocompleteNode) => boolean;
  disableAutoFocusFirst?: boolean;
  disableVirtualFocus?: boolean;
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

export interface AutocompleteCollectionProps extends JSX.HTMLAttributes<HTMLElement> {
  shouldUseVirtualFocus: boolean;
  disallowTypeAhead: boolean;
}

export interface AutocompleteAria {
  inputProps: JSX.InputHTMLAttributes<HTMLInputElement>;
  collectionProps: AutocompleteCollectionProps;
  collectionRef: RefObject<HTMLElement>;
  filter?: (nodeTextValue: string, node: AutocompleteNode) => boolean;
}

const itemSelector = [
  '[role="option"]',
  '[role="menuitem"]',
  '[role="menuitemcheckbox"]',
  '[role="menuitemradio"]',
  '[role="treeitem"]',
  '[role="row"]',
].join(',');

function isEnabled(element: HTMLElement) {
  return element.getAttribute('aria-disabled') !== 'true' && !element.hasAttribute('disabled');
}

function collectionItems(collection: HTMLElement | null, collectionId: string) {
  if (!collection) return [];
  return [...collection.querySelectorAll<HTMLElement>(itemSelector)]
    .filter(isEnabled)
    .map((element, index) => {
      element.id ||= `${collectionId}-item-${index}`;
      return element;
    });
}

function itemFromTarget(target: EventTarget | null, collection: HTMLElement | null) {
  if (!(target instanceof Element) || !collection) return null;
  const item = target.closest<HTMLElement>(itemSelector);
  return item && collection.contains(item) && isEnabled(item) ? item : null;
}

/**
 * Connects a text input to any Preact collection without owning or prescribing state.
 */
export function useAutocomplete(
  props: AriaAutocompleteProps,
  state: AutocompleteState,
): AutocompleteAria {
  const collectionId = useId(props.id);
  const shouldUseVirtualFocus = !props.disableVirtualFocus;
  // Set while typing forward: the first matching item receives virtual focus once the filtered
  // collection has rendered.
  const shouldFocusFirst = useRef(false);

  const setFocusedItem = useCallback(
    (item: HTMLElement | undefined) => {
      if (!item) {
        state.setFocusedNodeId(null);
        return;
      }
      state.setFocusedNodeId(item.id);
      item.scrollIntoView?.({ block: 'nearest' });
      if (!shouldUseVirtualFocus) item.focus();
    },
    [shouldUseVirtualFocus, state],
  );

  const clearVirtualFocus = useCallback(() => {
    state.setFocusedNodeId(null);
  }, [state]);

  // After each render, apply a pending "focus first item" request and drop virtual focus that
  // points at an item the filter removed.
  useLayoutEffect(() => {
    const collection = props.collectionRef.current;
    if (!collection) return;
    const items = collectionItems(collection, collectionId);
    if (shouldFocusFirst.current) {
      if (items[0]) {
        shouldFocusFirst.current = false;
        if (state.focusedNodeId !== items[0].id) setFocusedItem(items[0]);
        return;
      }
      if (collection.querySelector(itemSelector)) shouldFocusFirst.current = false;
    }
    if (state.focusedNodeId != null && !items.some((item) => item.id === state.focusedNodeId)) {
      state.setFocusedNodeId(null);
    }
  });

  const onInput = useCallback(
    (event: TargetedEvent<HTMLInputElement, Event>) => {
      const value = event.currentTarget.value;
      const inputType = (event as TargetedEvent<HTMLInputElement, InputEvent>).inputType ?? '';
      if (
        (inputType === 'insertText' ||
          inputType === 'insertCompositionText' ||
          inputType === 'insertFromComposition') &&
        !props.disableAutoFocusFirst
      ) {
        shouldFocusFirst.current = true;
      } else if (
        inputType.includes('insert') ||
        inputType.includes('delete') ||
        inputType.includes('history')
      ) {
        shouldFocusFirst.current = false;
        clearVirtualFocus();
      }
      state.setInputValue(value);
    },
    [clearVirtualFocus, props.disableAutoFocusFirst, state],
  );

  const onKeyDown = useCallback(
    (event: TargetedKeyboardEvent<HTMLInputElement>) => {
      if (event.isComposing) return;
      const items = collectionItems(props.collectionRef.current, collectionId);
      const current = items.findIndex((item) => item.id === state.focusedNodeId);
      let next: HTMLElement | undefined;

      switch (event.key) {
        case 'ArrowDown':
          next = current < 0 ? items[0] : (items[current + 1] ?? items[current]);
          break;
        case 'ArrowUp':
          next = current < 0 ? items.at(-1) : (items[current - 1] ?? items[current]);
          break;
        case 'Home':
        case 'End':
          // Shift+Home/End without a focused item selects text in the input.
          if (current < 0 && event.shiftKey) return;
          next = event.key === 'Home' ? items[0] : items.at(-1);
          break;
        case 'PageUp':
          next = items[0];
          break;
        case 'PageDown':
          next = items.at(-1);
          break;
        case 'Enter':
          if (current < 0) return;
          event.preventDefault();
          items[current]!.click();
          return;
        case 'Escape':
          if (current >= 0) clearVirtualFocus();
          return;
        case 'ArrowLeft':
        case 'ArrowRight':
          // Move the text cursor; keep the collection's place but drop the active descendant.
          if (current >= 0) clearVirtualFocus();
          return;
        default:
          return;
      }

      shouldFocusFirst.current = false;
      event.preventDefault();
      if (next) setFocusedItem(next);
    },
    [clearVirtualFocus, collectionId, props.collectionRef, setFocusedItem, state.focusedNodeId],
  );

  const filter = props.filter;
  return {
    inputProps: {
      role: 'combobox' as const,
      value: state.inputValue,
      enterKeyHint: 'go',
      autoComplete: 'off',
      autoCorrect: 'off',
      spellcheck: false,
      'aria-autocomplete': 'list',
      'aria-controls': collectionId,
      'aria-expanded': true,
      'aria-activedescendant': shouldUseVirtualFocus
        ? (state.focusedNodeId ?? undefined)
        : undefined,
      onInput,
      onKeyDown,
      onBlur() {
        if (shouldUseVirtualFocus) clearVirtualFocus();
      },
    },
    collectionProps: {
      id: collectionId,
      'aria-label': props['aria-label'] ?? (props['aria-labelledby'] ? undefined : 'Suggestions'),
      'aria-labelledby': props['aria-labelledby'],
      shouldUseVirtualFocus,
      disallowTypeAhead: shouldUseVirtualFocus,
      onMouseDown(event: TargetedMouseEvent<HTMLElement>) {
        // Keep DOM focus in the input while interacting with the collection.
        if (shouldUseVirtualFocus) event.preventDefault();
      },
      onPointerDown(event: TargetedPointerEvent<HTMLElement>) {
        if (shouldUseVirtualFocus && event.pointerType !== 'touch') event.preventDefault();
      },
      onPointerMove(event: TargetedPointerEvent<HTMLElement>) {
        const item = itemFromTarget(event.target, props.collectionRef.current);
        if (item) setFocusedItem(item);
      },
      onFocusCapture(event: TargetedFocusEvent<HTMLElement>) {
        const item = itemFromTarget(event.target, props.collectionRef.current);
        if (item) setFocusedItem(item);
      },
    },
    collectionRef: props.collectionRef,
    filter: filter
      ? (nodeTextValue, node) => filter(nodeTextValue, state.inputValue, node)
      : undefined,
  };
}
