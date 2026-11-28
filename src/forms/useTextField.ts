/*
 * Portions adapted from React Aria (`useTextField`), Copyright 2020 Adobe, licensed under the
 * Apache License 2.0. Modified for Preact by preact-a11y contributors.
 */
import type {
  JSX,
  RefObject,
  TargetedClipboardEvent,
  TargetedCompositionEvent,
  TargetedEvent,
  TargetedInputEvent,
  TargetedFocusEvent,
  TargetedKeyboardEvent,
} from '../preactTypes';
import { useState } from 'preact/hooks';
import { useFocusable } from '../interactions/useFocusable';
import { useField, type AriaFieldProps } from './useField';
import { useFormReset } from './useFormReset';
import {
  useFormValidation,
  useFormValidationState,
  type Validation,
  type ValidationResult,
} from './useFormValidation';

type TextInputEvent = TargetedEvent<HTMLInputElement, Event>;

export interface AriaTextFieldProps extends AriaFieldProps, Validation<string> {
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  name?: string;
  /** The `id` of a `<form>` to associate the input with. */
  form?: string;
  type?: 'email' | 'password' | 'search' | 'tel' | 'text' | 'url' | (string & {});
  autoComplete?: string;
  autoCapitalize?: 'off' | 'none' | 'on' | 'sentences' | 'words' | 'characters';
  autoCorrect?: string;
  spellCheck?: boolean | 'true' | 'false';
  inputMode?: 'none' | 'text' | 'tel' | 'url' | 'email' | 'numeric' | 'decimal' | 'search';
  enterKeyHint?: 'enter' | 'done' | 'go' | 'next' | 'previous' | 'search' | 'send';
  autoFocus?: boolean;
  excludeFromTabOrder?: boolean;
  isDisabled?: boolean;
  isReadOnly?: boolean;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  /** The element the input props are spread on. `type` and `pattern` only apply to `input`. */
  inputElementType?: 'input' | 'textarea';
  'aria-activedescendant'?: string;
  'aria-autocomplete'?: 'none' | 'inline' | 'list' | 'both';
  'aria-haspopup'?: boolean | 'false' | 'true' | 'menu' | 'listbox' | 'tree' | 'grid' | 'dialog';
  'aria-controls'?: string;
  'aria-errormessage'?: string;
  onChange?: (value: string) => void;
  onFocus?: (event: TargetedFocusEvent<HTMLElement>) => void;
  onBlur?: (event: TargetedFocusEvent<HTMLElement>) => void;
  onFocusChange?: (isFocused: boolean) => void;
  onKeyDown?: (event: TargetedKeyboardEvent<HTMLElement>) => void;
  onKeyUp?: (event: TargetedKeyboardEvent<HTMLElement>) => void;
  onInput?: (event: TextInputEvent) => void;
  onCopy?: (event: TargetedClipboardEvent<HTMLInputElement>) => void;
  onCut?: (event: TargetedClipboardEvent<HTMLInputElement>) => void;
  onPaste?: (event: TargetedClipboardEvent<HTMLInputElement>) => void;
  onCompositionStart?: (event: TargetedCompositionEvent<HTMLInputElement>) => void;
  onCompositionEnd?: (event: TargetedCompositionEvent<HTMLInputElement>) => void;
  onCompositionUpdate?: (event: TargetedCompositionEvent<HTMLInputElement>) => void;
  onSelect?: (event: TargetedEvent<HTMLInputElement, Event>) => void;
  onBeforeInput?: (event: TargetedInputEvent<HTMLInputElement>) => void;
}

export interface TextFieldAria extends ValidationResult {
  inputProps: JSX.InputHTMLAttributes<HTMLInputElement>;
  labelProps: JSX.LabelHTMLAttributes<HTMLLabelElement>;
  descriptionProps: JSX.HTMLAttributes<HTMLElement>;
  errorMessageProps: JSX.HTMLAttributes<HTMLElement>;
  /** The current text value. */
  value: string;
  /** Updates the text value (uncontrolled) and calls `onChange`. */
  setValue(value: string): void;
}

/** Controlled/uncontrolled string state that only reports real changes. */
export function useControlledString(
  value: string | undefined,
  defaultValue: string | undefined,
  onChange: ((value: string) => void) | undefined,
): [string, (value: string) => void] {
  const [uncontrolled, setUncontrolled] = useState(defaultValue ?? '');
  const current = value ?? uncontrolled;
  return [
    current,
    (next) => {
      if (value === undefined) setUncontrolled(next);
      if (next !== current) onChange?.(next);
    },
  ];
}

/**
 * Provides the behavior and accessibility implementation for a text field: labelling,
 * help text, controlled or uncontrolled value, native or ARIA validation, and form reset.
 */
export function useTextField(
  props: AriaTextFieldProps = {},
  ref?: RefObject<HTMLInputElement | HTMLTextAreaElement | null>,
): TextFieldAria {
  const {
    isDisabled = false,
    isReadOnly = false,
    isRequired = false,
    validationBehavior = 'aria',
    inputElementType = 'input',
  } = props;
  const [value, setValue] = useControlledString(props.value, props.defaultValue, props.onChange);
  const { focusableProps } = useFocusable(
    {
      autoFocus: props.autoFocus,
      excludeFromTabOrder: props.excludeFromTabOrder,
      isDisabled,
      onFocus: props.onFocus,
      onBlur: props.onBlur,
      onFocusChange: props.onFocusChange,
      onKeyDown: props.onKeyDown,
      onKeyUp: props.onKeyUp,
    },
    ref as RefObject<HTMLElement> | undefined,
  );
  const validationState = useFormValidationState({ ...props, value });
  const { isInvalid, validationErrors, validationDetails } = validationState.displayValidation;
  const { fieldProps, labelProps, descriptionProps, errorMessageProps } = useField({
    ...props,
    isInvalid,
    isRequired: isRequired && validationBehavior === 'aria',
    errorMessage:
      props.errorMessage ?? (validationErrors.length ? validationErrors.join(' ') : undefined),
  });

  const [initialValue] = useState(value);
  useFormReset(ref, props.defaultValue ?? initialValue, setValue);
  useFormValidation(props, validationState, ref);

  // Native text inputs are focusable by default; only override the tab order when asked to.
  const { tabIndex, ...focusHandlers } = focusableProps;

  const inputProps = {
    ...fieldProps,
    ...focusHandlers,
    ...(props.excludeFromTabOrder ? { tabIndex } : {}),
    'aria-disabled': undefined,
    autoComplete: props.autoComplete,
    autoCapitalize: props.autoCapitalize,
    autoCorrect: props.autoCorrect,
    // The DOM property is boolean; a 'false' string would enable spell checking.
    spellcheck: props.spellCheck === undefined ? undefined : String(props.spellCheck) === 'true',
    inputMode: props.inputMode,
    enterKeyHint: props.enterKeyHint,
    disabled: isDisabled,
    form: props.form,
    maxLength: props.maxLength,
    minLength: props.minLength,
    name: props.name,
    placeholder: props.placeholder,
    readOnly: isReadOnly,
    required: (isRequired && validationBehavior === 'native') || undefined,
    'aria-errormessage': props['aria-errormessage'],
    'aria-activedescendant': props['aria-activedescendant'],
    'aria-autocomplete': props['aria-autocomplete'],
    'aria-haspopup': props['aria-haspopup'],
    'aria-controls': props['aria-controls'],
    ...(inputElementType === 'input'
      ? {
          // Preact 11 only narrows `<input>` on a single literal `type`, so a union stays unchecked.
          type: (props.type ?? 'text') as JSX.InputHTMLAttributes['type'],
          pattern: props.pattern,
        }
      : {}),
    value,
    onInput(event: TextInputEvent) {
      setValue(event.currentTarget.value);
      props.onInput?.(event);
    },
    onCopy: props.onCopy,
    onCut: props.onCut,
    onPaste: props.onPaste,
    onCompositionStart: props.onCompositionStart,
    onCompositionEnd: props.onCompositionEnd,
    onCompositionUpdate: props.onCompositionUpdate,
    onSelect: props.onSelect,
    onBeforeInput: props.onBeforeInput,
  } as JSX.InputHTMLAttributes<HTMLInputElement>;

  return {
    inputProps,
    labelProps,
    descriptionProps,
    errorMessageProps,
    isInvalid,
    validationErrors,
    validationDetails,
    value,
    setValue,
  };
}
