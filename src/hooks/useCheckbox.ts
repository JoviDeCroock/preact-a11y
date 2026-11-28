/*
 * Portions adapted from React Aria (`useToggle`, `useCheckbox`) and React Stately
 * (`useToggleState`), Copyright 2020 Adobe, licensed under the Apache License 2.0.
 * Modified for Preact by preact-a11y contributors.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useId, useState } from 'preact/hooks';
import type { JSX, RefObject, TargetedEvent, TargetedMouseEvent } from '../preactTypes';
import { useFormReset } from '../forms/useFormReset';
import {
  resolveErrorMessage,
  useFormValidation,
  useFormValidationState,
  type ErrorMessage,
  type FormValidationState,
  type Validation,
  type ValidationDetails,
} from '../forms/useFormValidation';

export interface AriaCheckboxProps extends Validation<boolean> {
  id?: string;
  isSelected?: boolean;
  defaultSelected?: boolean;
  isIndeterminate?: boolean;
  isDisabled?: boolean;
  isReadOnly?: boolean;
  name?: string;
  value?: string;
  /** The `<form>` element to associate the input with. */
  form?: string;
  /** Help text referenced by `aria-describedby`. */
  description?: ComponentChildren;
  /** An error message referenced by `aria-describedby` while the checkbox is invalid. */
  errorMessage?: ErrorMessage;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-details'?: string;
  'aria-errormessage'?: string;
  'aria-controls'?: string;
  onChange?: (isSelected: boolean) => void;
}

export interface CheckboxAria {
  inputProps: JSX.InputHTMLAttributes<HTMLInputElement>;
  descriptionProps: { id: string };
  errorMessageProps: { id: string };
  isSelected: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  isInvalid: boolean;
  validationErrors: string[];
  validationDetails: ValidationDetails;
  /** Sets the selection state (ignored while read-only). */
  setSelected(isSelected: boolean): void;
}

/** @internal Options used by group items to share group state with a checkbox. */
export interface ToggleInputOptions {
  validation?: FormValidationState;
  onReset?: () => void;
  describedBy?: Array<string | false | null | undefined>;
}

/** @internal */
export function useToggleInput(
  props: AriaCheckboxProps,
  ref: RefObject<HTMLInputElement | null> | undefined,
  options: ToggleInputOptions = {},
): CheckboxAria {
  const {
    isDisabled = false,
    isReadOnly = false,
    isRequired = false,
    validationBehavior = 'aria',
  } = props;
  const [uncontrolled, setUncontrolled] = useState(props.defaultSelected ?? false);
  const [initialValue] = useState(() => props.isSelected ?? props.defaultSelected ?? false);
  const isSelected = props.isSelected ?? uncontrolled;
  const generatedId = useId();
  const baseId = props.id ?? `preact-a11y-checkbox-${generatedId}`;

  const ownValidation = useFormValidationState({ ...props, value: isSelected });
  const validation = options.validation ?? ownValidation;
  const { isInvalid, validationErrors, validationDetails } = validation.displayValidation;
  useFormValidation(props, validation, ref);

  function setSelected(next: boolean) {
    if (isReadOnly) return;
    if (props.isSelected === undefined) setUncontrolled(next);
    if (next !== isSelected) props.onChange?.(next);
  }

  useFormReset(ref, props.defaultSelected ?? initialValue, (value) => {
    if (options.onReset) options.onReset();
    else setSelected(value);
  });

  useEffect(() => {
    if (ref?.current) ref.current.indeterminate = !!props.isIndeterminate;
  });

  const descriptionId = `${baseId}-description`;
  const errorMessageId = `${baseId}-error`;
  // Inside a group, the group renders shared errors; only an item's own errorMessage is linked.
  const errorContent =
    isInvalid && (!options.validation || props.errorMessage != null)
      ? resolveErrorMessage(props.errorMessage, validation.displayValidation)
      : null;
  const describedBy =
    [
      props.description != null && descriptionId,
      errorContent != null && errorContent !== false && errorMessageId,
      props['aria-describedby'],
      ...(options.describedBy ?? []),
    ]
      .filter(Boolean)
      .join(' ') || undefined;

  return {
    inputProps: {
      ...(props.id != null ? { id: props.id } : {}),
      type: 'checkbox' as const,
      checked: isSelected,
      disabled: isDisabled,
      name: props.name,
      form: props.form,
      ...(props.value == null ? {} : { value: props.value }),
      required: (isRequired && validationBehavior === 'native') || undefined,
      'aria-required': (isRequired && validationBehavior === 'aria') || undefined,
      'aria-invalid': isInvalid || undefined,
      'aria-errormessage': props['aria-errormessage'],
      'aria-controls': props['aria-controls'],
      'aria-readonly': isReadOnly || undefined,
      'aria-checked': props.isIndeterminate ? ('mixed' as const) : undefined,
      'aria-label': props['aria-label'],
      'aria-labelledby': props['aria-labelledby'],
      'aria-describedby': describedBy,
      'aria-details': props['aria-details'],
      onClick(event: TargetedMouseEvent<HTMLInputElement>) {
        if (isReadOnly) event.preventDefault();
      },
      onChange(event: TargetedEvent<HTMLInputElement, Event>) {
        if (isReadOnly) return;
        setSelected(event.currentTarget.checked);
        validation.commitValidation();
      },
    } satisfies JSX.InputHTMLAttributes<HTMLInputElement>,
    descriptionProps: { id: descriptionId },
    errorMessageProps: { id: errorMessageId },
    isSelected,
    isDisabled,
    isReadOnly,
    isInvalid,
    validationErrors,
    validationDetails,
    setSelected,
  };
}

/**
 * Provides the behavior and accessibility implementation for a checkbox, including indeterminate
 * state, read-only handling, form reset, and native or ARIA validation.
 */
export function useCheckbox(
  props: AriaCheckboxProps = {},
  ref?: RefObject<HTMLInputElement | null>,
): CheckboxAria {
  return useToggleInput(props, ref);
}
