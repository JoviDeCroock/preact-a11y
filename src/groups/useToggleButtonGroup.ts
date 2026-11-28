/*
 * Portions adapted from React Aria (`useToggleButtonGroup`, `useToolbar`) and React Stately
 * (`useToggleGroupState`), Copyright 2024 Adobe, licensed under the Apache License 2.0.
 * Modified for Preact by preact-a11y contributors.
 */
import { useRef, useState } from 'preact/hooks';
import type { JSX, RefObject, TargetedKeyboardEvent } from '../preactTypes';
import { useLocale } from '../i18n/I18nProvider';
import {
  useToggleButton,
  type AriaToggleButtonProps,
  type ToggleButtonResult,
} from '../hooks/useToggleButton';

export interface ToggleGroupProps {
  /** @default 'single' */
  selectionMode?: 'single' | 'multiple';
  /** Whether at least one item must remain selected. */
  disallowEmptySelection?: boolean;
  /** The selected keys (controlled). */
  selectedKeys?: Iterable<string>;
  /** The initially selected keys (uncontrolled). */
  defaultSelectedKeys?: Iterable<string>;
  onSelectionChange?: (keys: Set<string>) => void;
  isDisabled?: boolean;
}

export interface ToggleGroupState {
  selectionMode: 'single' | 'multiple';
  isDisabled: boolean;
  selectedKeys: Set<string>;
  toggleKey(key: string): void;
  setSelected(key: string, isSelected: boolean): void;
  setSelectedKeys(keys: Set<string>): void;
}

/** Manages the selection of a group of toggle buttons. */
export function useToggleGroupState(props: ToggleGroupProps = {}): ToggleGroupState {
  const selectionMode = props.selectionMode ?? 'single';
  const [uncontrolled, setUncontrolled] = useState(() => new Set(props.defaultSelectedKeys));
  const selectedKeys =
    props.selectedKeys === undefined ? uncontrolled : new Set(props.selectedKeys);
  const latest = useRef(selectedKeys);
  latest.current = selectedKeys;

  function setSelectedKeys(keys: Set<string>) {
    latest.current = keys;
    if (props.selectedKeys === undefined) setUncontrolled(keys);
    props.onSelectionChange?.(keys);
  }

  function setSelected(key: string, isSelected: boolean) {
    if (props.isDisabled) return;
    const current = latest.current;
    let next: Set<string>;
    if (isSelected) {
      if (current.has(key) && (selectionMode === 'multiple' || current.size === 1)) return;
      next = selectionMode === 'single' ? new Set([key]) : new Set([...current, key]);
    } else {
      if (!current.has(key)) return;
      if (props.disallowEmptySelection && current.size === 1) return;
      next = new Set(current);
      next.delete(key);
    }
    setSelectedKeys(next);
  }

  return {
    selectionMode,
    isDisabled: props.isDisabled ?? false,
    selectedKeys,
    setSelectedKeys,
    setSelected,
    toggleKey(key) {
      setSelected(key, !latest.current.has(key));
    },
  };
}

export interface AriaToggleButtonGroupProps {
  orientation?: 'horizontal' | 'vertical';
  isDisabled?: boolean;
  /**
   * Determines the group role when no state is passed: `'single'` renders a `radiogroup`,
   * `'multiple'` a `toolbar`. Omit it to keep a plain `group`.
   */
  selectionMode?: 'single' | 'multiple';
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

const ITEM_SELECTOR = 'button:not([disabled]), [role="radio"]:not([aria-disabled="true"])';

function isToggleGroupState(value: unknown): value is ToggleGroupState {
  return !!value && typeof (value as ToggleGroupState).setSelected === 'function';
}

/**
 * Provides the behavior and accessibility implementation for a group of toggle buttons.
 * Accepts `(props, state, ref)` like React Aria, or the legacy `(props, ref)` form.
 */
export function useToggleButtonGroup(
  props: AriaToggleButtonGroupProps,
  stateOrRef: ToggleGroupState | RefObject<HTMLElement>,
  maybeRef?: RefObject<HTMLElement>,
) {
  const state = isToggleGroupState(stateOrRef) ? stateOrRef : undefined;
  const ref = state ? maybeRef : (stateOrRef as RefObject<HTMLElement>);
  const orientation = props.orientation ?? 'horizontal';
  const { direction } = useLocale();
  const selectionMode = state?.selectionMode ?? props.selectionMode;
  const isDisabled = props.isDisabled || state?.isDisabled;
  const role: 'radiogroup' | 'toolbar' | 'group' =
    selectionMode === 'single' ? 'radiogroup' : selectionMode === 'multiple' ? 'toolbar' : 'group';

  return {
    groupProps: {
      role,
      'aria-label': props['aria-label'],
      'aria-labelledby': props['aria-label'] == null ? props['aria-labelledby'] : undefined,
      'aria-orientation': role === 'group' ? undefined : orientation,
      'aria-disabled': isDisabled || undefined,
      onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
        const root = ref?.current;
        if (!root || isDisabled || !root.contains(event.target as Node)) return;
        const items = Array.from(root.querySelectorAll<HTMLElement>(ITEM_SELECTOR));
        if (!items.length) return;
        const current = items.indexOf(document.activeElement as HTMLElement);
        const reverse = direction === 'rtl' && orientation === 'horizontal';
        const nextKey = orientation === 'horizontal' ? 'ArrowRight' : 'ArrowDown';
        const previousKey = orientation === 'horizontal' ? 'ArrowLeft' : 'ArrowUp';
        let target: HTMLElement | undefined;
        if (event.key === nextKey || event.key === previousKey) {
          const delta = (event.key === nextKey ? 1 : -1) * (reverse ? -1 : 1);
          target = items[Math.min(items.length - 1, Math.max(0, current + delta))];
        } else if (event.key === 'Home') target = items[0];
        else if (event.key === 'End') target = items.at(-1);
        else if (event.key === 'Tab') {
          // Move focus to the edge so the browser's Tab leaves the whole group.
          (event.shiftKey ? items[0] : items.at(-1))?.focus();
          return;
        } else return;
        event.preventDefault();
        event.stopPropagation();
        target?.focus();
      },
    } satisfies JSX.HTMLAttributes<HTMLElement>,
  };
}

export interface AriaToggleButtonGroupItemProps extends AriaToggleButtonProps {
  id: string;
}

/**
 * Provides the behavior for a toggle button inside a group. With a group `state`, single
 * selection renders `role="radio"` with `aria-checked`; multiple selection uses `aria-pressed`.
 */
export function useToggleButtonGroupItem(
  props: AriaToggleButtonGroupItemProps,
  stateOrRef?: ToggleGroupState | RefObject<Element>,
  maybeRef?: RefObject<Element>,
): ToggleButtonResult {
  const state = isToggleGroupState(stateOrRef) ? stateOrRef : undefined;
  const ref = state ? maybeRef : (stateOrRef as RefObject<Element> | undefined);
  const result = useToggleButton(
    state
      ? {
          ...props,
          isDisabled: props.isDisabled || state.isDisabled,
          isSelected: state.selectedKeys.has(props.id),
          onChange(isSelected) {
            state.setSelected(props.id, isSelected);
            props.onChange?.(isSelected);
          },
        }
      : props,
    ref,
  );
  if (state?.selectionMode !== 'single') return result;
  const { 'aria-pressed': _pressed, ...buttonProps } = result.buttonProps;
  return {
    ...result,
    buttonProps: {
      ...buttonProps,
      role: 'radio',
      'aria-checked': result.isSelected,
    } as JSX.ButtonHTMLAttributes<HTMLButtonElement>,
  };
}
