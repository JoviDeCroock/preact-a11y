/*
 * Portions adapted from React Aria (`useCheckboxGroup`, `useCheckboxGroupItem`) and React Stately
 * (`useCheckboxGroupState`), Copyright 2020 Adobe, licensed under the Apache License 2.0.
 * Modified for Preact by preact-a11y contributors.
 */
import type { JSX, RefObject, TargetedFocusEvent } from '../preactTypes';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useField, type AriaFieldProps } from '../forms/useField';
import {
  DEFAULT_VALIDATION_RESULT,
  mergeValidation,
  resolveErrorMessage,
  useFormValidationState,
  type FormValidationState,
  type Validation,
  type ValidationBehavior,
  type ValidationResult,
} from '../forms/useFormValidation';
import { useToggleInput, type AriaCheckboxProps, type CheckboxAria } from '../hooks/useCheckbox';

export interface AriaCheckboxGroupProps
  extends AriaFieldProps, Omit<Validation<readonly string[]>, 'isRequired' | 'isInvalid'> {
  isDisabled?: boolean;
  isReadOnly?: boolean;
  orientation?: 'horizontal' | 'vertical';
  /** The selected values (controlled). */
  value?: readonly string[];
  /** The initially selected values (uncontrolled). */
  defaultValue?: readonly string[];
  onChange?: (value: string[]) => void;
  /** The name shared by every checkbox in the group, used for form submission. */
  name?: string;
  form?: string;
  'aria-errormessage'?: string;
  onFocus?: (event: TargetedFocusEvent<HTMLElement>) => void;
  onBlur?: (event: TargetedFocusEvent<HTMLElement>) => void;
  onFocusChange?: (isFocused: boolean) => void;
}

export interface CheckboxGroupState extends FormValidationState {
  value: readonly string[];
  defaultValue: readonly string[];
  isDisabled: boolean;
  isReadOnly: boolean;
  /** Whether the group requires a selection and none is made. */
  isRequired: boolean;
  isInvalid: boolean;
  isSelected(value: string): boolean;
  setValue(value: readonly string[]): void;
  addValue(value: string): void;
  removeValue(value: string): void;
  toggleValue(value: string): void;
  setInvalid(value: string, validation: ValidationResult): void;
  name?: string;
  form?: string;
  validationBehavior: ValidationBehavior;
  descriptionId?: string;
  errorMessageId?: string;
}

function useCheckboxGroupState(props: AriaCheckboxGroupProps): CheckboxGroupState {
  const [uncontrolled, setUncontrolled] = useState<readonly string[]>(props.defaultValue ?? []);
  const selected = props.value ?? uncontrolled;
  const [initialValue] = useState(selected);
  const latest = useRef(selected);
  latest.current = selected;
  const invalidValues = useRef(new Map<string, ValidationResult>());
  const validation = useFormValidationState({ ...props, value: selected });
  const isDisabled = props.isDisabled ?? false;
  const isReadOnly = props.isReadOnly ?? false;

  function setValue(next: readonly string[]) {
    if (isReadOnly || isDisabled) return;
    const previous = latest.current;
    latest.current = next;
    if (props.value === undefined) setUncontrolled(next);
    if (previous.length !== next.length || previous.some((item, index) => item !== next[index])) {
      props.onChange?.([...next]);
    }
  }

  function addValue(value: string) {
    if (!latest.current.includes(value)) setValue([...latest.current, value]);
  }
  function removeValue(value: string) {
    if (latest.current.includes(value)) setValue(latest.current.filter((item) => item !== value));
  }

  return {
    ...validation,
    value: selected,
    defaultValue: props.defaultValue ?? initialValue,
    isDisabled,
    isReadOnly,
    isRequired: !!props.isRequired && selected.length === 0,
    isInvalid: validation.displayValidation.isInvalid,
    isSelected: (value) => selected.includes(value),
    setValue,
    addValue,
    removeValue,
    toggleValue(value) {
      if (latest.current.includes(value)) removeValue(value);
      else addValue(value);
    },
    setInvalid(value, result) {
      const next = new Map(invalidValues.current);
      if (result.isInvalid) next.set(value, result);
      else next.delete(value);
      invalidValues.current = next;
      validation.updateValidation(mergeValidation(...next.values()));
    },
    name: props.name,
    form: props.form,
    validationBehavior: props.validationBehavior ?? 'aria',
  };
}

/**
 * Provides the behavior and accessibility implementation for a checkbox group. The returned
 * `state` is passed to `useCheckboxGroupItem` for each checkbox.
 */
export function useCheckboxGroup(props: AriaCheckboxGroupProps = {}) {
  const state = useCheckboxGroupState(props);
  const display = state.displayValidation;
  const errorContent = display.isInvalid ? resolveErrorMessage(props.errorMessage, display) : null;
  const { fieldProps, labelProps, descriptionProps, errorMessageProps } = useField({
    ...props,
    labelElementType: 'span',
    isInvalid: display.isInvalid,
    errorMessage: errorContent == null || errorContent === false ? undefined : errorContent,
  });
  state.descriptionId = props.description != null ? descriptionProps.id : undefined;
  state.errorMessageId = errorMessageProps.id;
  const isFocusWithin = useRef(false);

  return {
    state,
    groupProps: {
      ...fieldProps,
      role: 'group' as const,
      // `aria-invalid`/`aria-required` are not supported on `role="group"`; the checkboxes carry them.
      'aria-invalid': undefined,
      'aria-required': undefined,
      'aria-errormessage': props['aria-errormessage'],
      'aria-disabled': props.isDisabled || undefined,
      'aria-readonly': props.isReadOnly || undefined,
      onfocusin(event: TargetedFocusEvent<HTMLElement>) {
        if (isFocusWithin.current) return;
        isFocusWithin.current = true;
        props.onFocus?.(event);
        props.onFocusChange?.(true);
      },
      onfocusout(event: TargetedFocusEvent<HTMLElement>) {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        isFocusWithin.current = false;
        props.onBlur?.(event);
        props.onFocusChange?.(false);
      },
    } satisfies JSX.HTMLAttributes<HTMLDivElement>,
    labelProps: { id: labelProps.id },
    descriptionProps,
    errorMessageProps,
    isInvalid: display.isInvalid,
    validationErrors: display.validationErrors,
    validationDetails: display.validationDetails,
  };
}

export interface AriaCheckboxGroupItemProps extends Omit<AriaCheckboxProps, 'value'> {
  value?: string;
}

function isGroupState(value: unknown): value is CheckboxGroupState {
  return !!value && typeof (value as CheckboxGroupState).addValue === 'function';
}

/**
 * Provides the behavior for a checkbox inside a checkbox group. Pass the group `state` from
 * `useCheckboxGroup` (React Aria signature); the legacy `(props, ref)` form behaves like a
 * controlled `useCheckbox`.
 */
export function useCheckboxGroupItem(
  props: AriaCheckboxGroupItemProps,
  stateOrRef?: CheckboxGroupState | RefObject<HTMLInputElement | null>,
  maybeRef?: RefObject<HTMLInputElement | null>,
): CheckboxAria {
  const state = isGroupState(stateOrRef) ? stateOrRef : undefined;
  const ref = state ? maybeRef : (stateOrRef as RefObject<HTMLInputElement | null> | undefined);
  const value = props.value ?? '';
  const isSelected = state ? state.isSelected(value) : props.isSelected;
  const validationBehavior = props.validationBehavior ?? state?.validationBehavior;

  // Item-level validation (e.g. a `validate` on one checkbox) is always realtime.
  const { realtimeValidation } = useFormValidationState({
    ...props,
    value: isSelected ?? false,
    name: undefined,
    validationBehavior: 'aria',
  });
  const nativeValidation = useRef(DEFAULT_VALIDATION_RESULT);
  const updateValidation = () => {
    state?.setInvalid(
      value,
      realtimeValidation.isInvalid ? realtimeValidation : nativeValidation.current,
    );
  };
  useEffect(updateValidation);

  let groupValidation: FormValidationState | undefined;
  if (state) {
    const combinedRealtime = state.realtimeValidation.isInvalid
      ? state.realtimeValidation
      : realtimeValidation;
    groupValidation = {
      realtimeValidation: combinedRealtime,
      displayValidation:
        validationBehavior === 'native' ? state.displayValidation : combinedRealtime,
      resetValidation: state.resetValidation,
      commitValidation: state.commitValidation,
      updateValidation(result) {
        nativeValidation.current = result;
        updateValidation();
      },
    };
  }

  return useToggleInput(
    {
      ...props,
      value,
      isSelected,
      isReadOnly: props.isReadOnly || state?.isReadOnly,
      isDisabled: props.isDisabled || state?.isDisabled,
      isRequired: props.isRequired ?? state?.isRequired,
      name: props.name ?? state?.name,
      form: props.form ?? state?.form,
      validationBehavior,
      onChange(next) {
        if (state) {
          if (next) state.addValue(value);
          else state.removeValue(value);
        }
        props.onChange?.(next);
      },
    },
    ref,
    state
      ? {
          validation: groupValidation,
          onReset: () => state.setValue(state.defaultValue),
          describedBy: [state.isInvalid && state.errorMessageId, state.descriptionId],
        }
      : {},
  );
}
