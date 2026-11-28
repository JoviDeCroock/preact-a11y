/*
 * Portions adapted from React Aria (`useSwitch`), Copyright 2020 Adobe, licensed under the
 * Apache License 2.0. Modified for Preact by preact-a11y contributors.
 */
import type { JSX, RefObject } from '../preactTypes';
import { useCheckbox, type AriaCheckboxProps, type CheckboxAria } from './useCheckbox';

export type AriaSwitchProps = Omit<AriaCheckboxProps, 'isIndeterminate'>;

export interface SwitchAria extends CheckboxAria {}

/** Provides switch semantics (`role="switch"`) on top of a native checkbox input. */
export function useSwitch(
  props: AriaSwitchProps = {},
  ref?: RefObject<HTMLInputElement | null>,
): SwitchAria {
  const result = useCheckbox({ ...props, isIndeterminate: undefined }, ref);
  return {
    ...result,
    inputProps: {
      ...result.inputProps,
      role: 'switch' as const,
      'aria-checked': undefined,
    } satisfies JSX.InputHTMLAttributes<HTMLInputElement>,
  };
}
