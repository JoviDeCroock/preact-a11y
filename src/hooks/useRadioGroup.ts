/*
 * Portions adapted from React Aria (`useRadioGroup`) and React Stately (`useRadioGroupState`),
 * Copyright 2020 Adobe, licensed under the Apache License 2.0.
 * Modified for Preact by preact-a11y contributors.
 */
import { useId, useRef, useState } from 'preact/hooks';
import type { JSX, TargetedFocusEvent, TargetedKeyboardEvent } from '../preactTypes';
import { useField, type AriaFieldProps } from '../forms/useField';
import {
  resolveErrorMessage,
  useFormValidationState,
  type FormValidationState,
  type Validation,
  type ValidationBehavior,
} from '../forms/useFormValidation';
import { useLocale } from '../i18n/I18nProvider';

export interface AriaRadioGroupProps
  extends AriaFieldProps, Omit<Validation<string | null>, 'isRequired' | 'isInvalid'> {
  name?: string;
  /** The `<form>` element to associate the radios with. */
  form?: string;
  /** @default 'vertical' */
  orientation?: 'horizontal' | 'vertical';
  isDisabled?: boolean;
  isReadOnly?: boolean;
  /** The selected value (controlled). */
  value?: string | null;
  /** The initially selected value (uncontrolled). */
  defaultValue?: string | null;
  onChange?: (value: string) => void;
  'aria-errormessage'?: string;
  onFocus?: (event: TargetedFocusEvent<HTMLElement>) => void;
  onBlur?: (event: TargetedFocusEvent<HTMLElement>) => void;
  onFocusChange?: (isFocused: boolean) => void;
}

export interface RadioGroupState extends FormValidationState {
  name: string;
  form?: string;
  selectedValue: string | null;
  defaultSelectedValue: string | null;
  setSelectedValue(value: string | null): void;
  lastFocusedValue: string | null;
  setLastFocusedValue(value: string | null): void;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  validationBehavior: ValidationBehavior;
  descriptionId?: string;
  errorMessageId?: string;
}

function useRadioGroupState(props: AriaRadioGroupProps, generatedName: string): RadioGroupState {
  const [uncontrolled, setUncontrolled] = useState<string | null>(props.defaultValue ?? null);
  const selectedValue = props.value !== undefined ? props.value : uncontrolled;
  const [initialValue] = useState(selectedValue);
  const [lastFocusedValue, setLastFocusedValue] = useState<string | null>(null);
  const latest = useRef(selectedValue);
  latest.current = selectedValue;
  const validation = useFormValidationState({ ...props, value: selectedValue });
  const isDisabled = props.isDisabled ?? false;
  const isReadOnly = props.isReadOnly ?? false;

  return {
    ...validation,
    name: props.name ?? generatedName,
    form: props.form,
    selectedValue,
    defaultSelectedValue: props.value !== undefined ? initialValue : (props.defaultValue ?? null),
    setSelectedValue(value) {
      if (isReadOnly || isDisabled) return;
      const changed = value !== latest.current;
      latest.current = value;
      if (props.value === undefined) setUncontrolled(value);
      if (changed && value != null) props.onChange?.(value);
      validation.commitValidation();
    },
    lastFocusedValue,
    setLastFocusedValue,
    isDisabled,
    isReadOnly,
    isRequired: props.isRequired ?? false,
    isInvalid: validation.displayValidation.isInvalid,
    validationBehavior: props.validationBehavior ?? 'aria',
  };
}

function enabledRadios(group: HTMLElement): HTMLInputElement[] {
  return Array.from(group.querySelectorAll<HTMLInputElement>('input[type="radio"]')).filter(
    (radio) => !radio.disabled,
  );
}

/**
 * Provides the behavior and accessibility implementation for a radio group: labelling,
 * arrow-key navigation (RTL aware), validation, and the shared state consumed by `useRadio`.
 */
export function useRadioGroup(props: AriaRadioGroupProps = {}) {
  const { direction } = useLocale();
  const orientation = props.orientation ?? 'vertical';
  const generatedName = `preact-a11y-radio-${useId()}`;
  const state = useRadioGroupState(props, generatedName);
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

  function move(event: TargetedKeyboardEvent<HTMLElement>, delta: 1 | -1) {
    const radios = enabledRadios(event.currentTarget);
    if (!radios.length) return;
    const index = radios.indexOf(event.target as HTMLInputElement);
    const next =
      index === -1
        ? radios[delta === 1 ? 0 : radios.length - 1]!
        : radios[(index + delta + radios.length) % radios.length]!;
    event.preventDefault();
    next.focus();
    state.setSelectedValue(next.value);
  }

  return {
    state,
    radioGroupProps: {
      ...fieldProps,
      role: 'radiogroup' as const,
      'aria-invalid': display.isInvalid || undefined,
      'aria-errormessage': props['aria-errormessage'],
      'aria-readonly': props.isReadOnly || undefined,
      'aria-required': props.isRequired || undefined,
      'aria-disabled': props.isDisabled || undefined,
      'aria-orientation': orientation,
      onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const flip = direction === 'rtl' && orientation !== 'vertical';
        if (event.key === 'ArrowDown') move(event, 1);
        else if (event.key === 'ArrowUp') move(event, -1);
        else if (event.key === 'ArrowRight') move(event, flip ? -1 : 1);
        else if (event.key === 'ArrowLeft') move(event, flip ? 1 : -1);
      },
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
        if (!state.selectedValue) state.setLastFocusedValue(null);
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
