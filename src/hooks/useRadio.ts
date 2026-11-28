/*
 * Portions adapted from React Aria (`useRadio`), Copyright 2020 Adobe, licensed under the
 * Apache License 2.0. Modified for Preact by preact-a11y contributors.
 */
import type { JSX, RefObject, TargetedEvent, TargetedMouseEvent } from '../preactTypes';
import { useState } from 'preact/hooks';
import { useFormReset } from '../forms/useFormReset';
import {
  DEFAULT_VALIDATION_RESULT,
  useFormValidation,
  type FormValidationState,
} from '../forms/useFormValidation';
import type { RadioGroupState } from './useRadioGroup';

export interface AriaRadioProps {
  value: string;
  id?: string;
  name?: string;
  form?: string;
  isSelected?: boolean;
  defaultSelected?: boolean;
  isDisabled?: boolean;
  isReadOnly?: boolean;
  isRequired?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  onChange?: (value: string) => void;
  onFocus?: (event: FocusEvent) => void;
}

/**
 * Provides the behavior and accessibility implementation for a radio button. Pass the `state`
 * returned by `useRadioGroup` for roving tab index, group validation, and form reset; without it
 * the radio manages its own selection.
 */
export function useRadio(
  props: AriaRadioProps,
  state?: RadioGroupState,
  ref?: RefObject<HTMLInputElement | null>,
) {
  const [uncontrolled, setUncontrolled] = useState(props.defaultSelected ?? false);
  const isDisabled = !!(props.isDisabled || state?.isDisabled);
  const isReadOnly = !!(props.isReadOnly || state?.isReadOnly);
  const isSelected = state
    ? state.selectedValue === props.value
    : (props.isSelected ?? uncontrolled);
  const validationBehavior = state?.validationBehavior ?? 'aria';
  const isRequired = state ? state.isRequired : !!props.isRequired;

  useFormReset(ref, state?.defaultSelectedValue ?? null, (value) => {
    if (state) state.setSelectedValue(value);
    else if (props.isSelected === undefined) setUncontrolled(props.defaultSelected ?? false);
  });
  // Validation is a no-op without a group state.
  useFormValidation(
    { validationBehavior: state ? validationBehavior : undefined },
    state ?? NOOP_VALIDATION,
    state ? ref : undefined,
  );

  let tabIndex: number | undefined;
  if (state) {
    tabIndex = -1;
    if (state.selectedValue != null) {
      if (state.selectedValue === props.value) tabIndex = 0;
    } else if (state.lastFocusedValue === props.value || state.lastFocusedValue == null) {
      tabIndex = 0;
    }
    if (isDisabled) tabIndex = undefined;
  }

  const describedBy =
    [props['aria-describedby'], state?.isInvalid && state.errorMessageId, state?.descriptionId]
      .filter(Boolean)
      .join(' ') || undefined;

  return {
    inputProps: {
      ...(props.id != null ? { id: props.id } : {}),
      checked: isSelected,
      disabled: isDisabled,
      name: state?.name ?? props.name,
      form: state?.form ?? props.form,
      required: state ? (isRequired && validationBehavior === 'native') || undefined : isRequired,
      tabIndex,
      type: 'radio' as const,
      value: props.value,
      'aria-label': props['aria-label'],
      'aria-labelledby': props['aria-labelledby'],
      'aria-describedby': describedBy,
      'aria-readonly': (!state && isReadOnly) || undefined,
      onClick(event: TargetedMouseEvent<HTMLInputElement>) {
        if (isReadOnly) event.preventDefault();
      },
      onFocus(event: FocusEvent) {
        state?.setLastFocusedValue(props.value);
        props.onFocus?.(event);
      },
      onChange(event: TargetedEvent<HTMLInputElement, Event>) {
        if (isReadOnly || !event.currentTarget.checked) return;
        if (state) {
          state.setSelectedValue(props.value);
          return;
        }
        if (props.isSelected === undefined) setUncontrolled(true);
        props.onChange?.(props.value);
      },
    } satisfies JSX.InputHTMLAttributes<HTMLInputElement>,
    isDisabled,
    isReadOnly,
    isSelected,
  };
}

const NOOP_VALIDATION: FormValidationState = {
  realtimeValidation: DEFAULT_VALIDATION_RESULT,
  displayValidation: DEFAULT_VALIDATION_RESULT,
  updateValidation() {},
  resetValidation() {},
  commitValidation() {},
};
