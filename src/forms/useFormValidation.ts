/*
 * Portions adapted from React Aria / React Stately (`useFormValidation`,
 * `useFormValidationState`), Copyright 2023 Adobe, licensed under the Apache License 2.0.
 * Modified for Preact by preact-a11y contributors.
 */
import { createContext } from 'preact';
import type { ComponentChildren } from 'preact';
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { RefObject } from '../preactTypes';

export type ValidationError = string | string[];
export type ValidationErrors = Record<string, ValidationError>;
export type ValidationFunction<T> = (value: T) => ValidationError | true | null | undefined;
export type ValidationBehavior = 'aria' | 'native';

/** A snapshot of the native `ValidityState` flags. */
export interface ValidationDetails {
  badInput: boolean;
  customError: boolean;
  patternMismatch: boolean;
  rangeOverflow: boolean;
  rangeUnderflow: boolean;
  stepMismatch: boolean;
  tooLong: boolean;
  tooShort: boolean;
  typeMismatch: boolean;
  valueMissing: boolean;
  valid: boolean;
}

export interface ValidationResult {
  /** Whether the input value is invalid. */
  isInvalid: boolean;
  /** The current error messages for the input if it is invalid, otherwise an empty array. */
  validationErrors: string[];
  /** The native validation details for the input. */
  validationDetails: ValidationDetails;
}

/** An error message, or a function that renders one from the current validation result. */
export type ErrorMessage =
  | ComponentChildren
  | ((validation: ValidationResult) => ComponentChildren);

export interface Validation<T> {
  /** Whether user input is required on the input before form submission. */
  isRequired?: boolean;
  /** Whether the input value is invalid. */
  isInvalid?: boolean;
  /** @deprecated Use `isInvalid` instead. */
  validationState?: 'valid' | 'invalid';
  /**
   * Whether to use native HTML form validation to prevent form submission when the value is
   * missing or invalid, or mark the field as required or invalid via ARIA.
   * @default 'aria'
   */
  validationBehavior?: ValidationBehavior;
  /**
   * A function that returns an error message if a given value is invalid. Validation errors are
   * displayed to the user when the form is submitted if `validationBehavior="native"`. For
   * realtime validation, use the `isInvalid` prop instead.
   */
  validate?: ValidationFunction<T>;
}

export const VALID_VALIDITY_STATE: ValidationDetails = {
  badInput: false,
  customError: false,
  patternMismatch: false,
  rangeOverflow: false,
  rangeUnderflow: false,
  stepMismatch: false,
  tooLong: false,
  tooShort: false,
  typeMismatch: false,
  valueMissing: false,
  valid: true,
};

const CUSTOM_VALIDITY_STATE: ValidationDetails = {
  badInput: false,
  customError: true,
  patternMismatch: false,
  rangeOverflow: false,
  rangeUnderflow: false,
  stepMismatch: false,
  tooLong: false,
  tooShort: false,
  typeMismatch: false,
  valueMissing: false,
  valid: false,
};

export const DEFAULT_VALIDATION_RESULT: ValidationResult = {
  isInvalid: false,
  validationDetails: VALID_VALIDITY_STATE,
  validationErrors: [],
};

/** Server-side validation errors keyed by field `name`, provided by `<Form validationErrors>`. */
export const FormValidationContext = /* @__PURE__ */ createContext<ValidationErrors>({});

export interface FormValidationState {
  /** Realtime validation results, updated as the user edits the value. */
  realtimeValidation: ValidationResult;
  /** Currently displayed validation results, updated when the user commits their changes. */
  displayValidation: ValidationResult;
  /** Updates the current validation result. Not displayed until `commitValidation` is called. */
  updateValidation(result: ValidationResult): void;
  /** Resets the displayed validation state to valid when the user resets the form. */
  resetValidation(): void;
  /** Commits the realtime validation so it is displayed to the user. */
  commitValidation(): void;
}

export interface FormValidationStateOptions<T> extends Validation<T> {
  builtinValidation?: ValidationResult;
  name?: string | string[];
  value: T | null | undefined;
}

/**
 * Tracks realtime and displayed validation for a form field. Pass `parentState` to delegate to a
 * group's validation state (e.g. a checkbox inside a checkbox group).
 */
export function useFormValidationState<T>(
  props: FormValidationStateOptions<T>,
  parentState?: FormValidationState,
): FormValidationState {
  const state = useFormValidationStateImpl(props);
  return parentState ?? state;
}

function useFormValidationStateImpl<T>(props: FormValidationStateOptions<T>): FormValidationState {
  let { isInvalid, builtinValidation } = props;
  const { validationState, name, value, validate, validationBehavior = 'aria' } = props;
  if (validationState) isInvalid ||= validationState === 'invalid';

  const controlledError: ValidationResult | null =
    isInvalid !== undefined
      ? { isInvalid, validationErrors: [], validationDetails: CUSTOM_VALIDITY_STATE }
      : null;

  const clientError = useMemo(() => {
    if (!validate || value == null) return null;
    return getValidationResult(runValidate(validate, value));
  }, [validate, value]);

  if (builtinValidation?.validationDetails.valid) builtinValidation = undefined;

  const serverErrors = useContext(FormValidationContext);
  const serverErrorMessages = useMemo(() => {
    if (!name) return [];
    return Array.isArray(name)
      ? name.flatMap((item) => asArray(serverErrors[item]))
      : asArray(serverErrors[name]);
  }, [serverErrors, name]);

  // Show server errors when the form gets new errors; clear them once the user commits a change.
  const [lastServerErrors, setLastServerErrors] = useState(serverErrors);
  const [isServerErrorCleared, setServerErrorCleared] = useState(false);
  if (serverErrors !== lastServerErrors) {
    setLastServerErrors(serverErrors);
    setServerErrorCleared(false);
  }
  const serverError = useMemo(
    () => getValidationResult(isServerErrorCleared ? [] : serverErrorMessages),
    [isServerErrorCleared, serverErrorMessages],
  );

  const nextValidation = useRef(DEFAULT_VALIDATION_RESULT);
  const [currentValidity, setCurrentValidity] = useState(DEFAULT_VALIDATION_RESULT);
  const lastError = useRef(DEFAULT_VALIDATION_RESULT);
  const [commitQueued, setCommitQueued] = useState(false);

  const flushCommit = () => {
    if (!commitQueued) return;
    setCommitQueued(false);
    const error = clientError || builtinValidation || nextValidation.current;
    if (!isEqualValidation(error, lastError.current)) {
      lastError.current = error;
      setCurrentValidity(error);
    }
  };
  // Commit after render so the latest value has been validated.
  useEffect(flushCommit);

  const realtimeValidation =
    controlledError || serverError || clientError || builtinValidation || DEFAULT_VALIDATION_RESULT;
  const displayValidation =
    validationBehavior === 'native'
      ? controlledError || serverError || currentValidity
      : controlledError || serverError || clientError || builtinValidation || currentValidity;

  return {
    realtimeValidation,
    displayValidation,
    updateValidation(result) {
      if (validationBehavior === 'aria' && !isEqualValidation(currentValidity, result)) {
        setCurrentValidity(result);
      } else {
        nextValidation.current = result;
      }
    },
    resetValidation() {
      const error = DEFAULT_VALIDATION_RESULT;
      if (!isEqualValidation(error, lastError.current)) {
        lastError.current = error;
        setCurrentValidity(error);
      }
      if (validationBehavior === 'native') setCommitQueued(false);
      setServerErrorCleared(true);
    },
    commitValidation() {
      if (validationBehavior === 'native') setCommitQueued(true);
      setServerErrorCleared(true);
    },
  };
}

type ValidatableElement = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export interface FormValidationOptions {
  validationBehavior?: ValidationBehavior;
  /** Focuses the field when it is the first invalid control of a submitted form. */
  focus?: () => void;
}

function useEventCallback<Args extends unknown[]>(callback: (...args: Args) => void) {
  const ref = useRef(callback);
  useLayoutEffect(() => {
    ref.current = callback;
  });
  return useMemo(
    () =>
      (...args: Args) =>
        ref.current(...args),
    [],
  );
}

/**
 * Connects a validation state to a native form control: syncs custom validity in native mode,
 * displays errors on `invalid`/`change`, clears them on form reset, and focuses the first invalid
 * control when a form submission is blocked.
 */
export function useFormValidation(
  props: FormValidationOptions,
  state: FormValidationState,
  ref: RefObject<ValidatableElement | null> | undefined,
): void {
  const { validationBehavior, focus } = props;

  // Runs before the commit effect in useFormValidationState.
  useLayoutEffect(() => {
    const input = ref?.current;
    if (validationBehavior !== 'native' || !input || !('setCustomValidity' in input)) return;
    if (input.disabled) return;
    const errorMessage = state.realtimeValidation.isInvalid
      ? state.realtimeValidation.validationErrors.join(' ') || 'Invalid value.'
      : '';
    input.setCustomValidity(errorMessage);
    // Prevent the default browser tooltip for the validation message.
    if (!input.hasAttribute('title')) input.title = '';
    if (!state.realtimeValidation.isInvalid) state.updateValidation(getNativeValidity(input));
  });

  const onReset = useEventCallback(() => state.resetValidation());
  const onInvalid = useEventCallback((event: Event) => {
    // Only commit if no error is displayed yet, so unresolved server errors are not cleared.
    if (!state.displayValidation.isInvalid) state.commitValidation();
    const form = ref?.current?.form;
    if (!event.defaultPrevented && ref && form && getFirstInvalidInput(form) === ref.current) {
      if (focus) focus();
      else ref.current?.focus();
    }
    // Prevent the default browser error UI.
    event.preventDefault();
  });
  const onChange = useEventCallback(() => state.commitValidation());

  useEffect(() => {
    const input = ref?.current;
    if (!input) return;
    const form = input.form;
    input.addEventListener('invalid', onInvalid);
    input.addEventListener('change', onChange);
    form?.addEventListener('reset', onReset);
    return () => {
      input.removeEventListener('invalid', onInvalid);
      input.removeEventListener('change', onChange);
      form?.removeEventListener('reset', onReset);
    };
  }, [ref, validationBehavior, onChange, onInvalid, onReset]);
}

export function getValidity(input: ValidatableElement): ValidationDetails {
  // ValidityState is live; snapshot it so renders stay predictable.
  const validity = input.validity;
  return {
    badInput: validity.badInput,
    customError: validity.customError,
    patternMismatch: validity.patternMismatch,
    rangeOverflow: validity.rangeOverflow,
    rangeUnderflow: validity.rangeUnderflow,
    stepMismatch: validity.stepMismatch,
    tooLong: validity.tooLong,
    tooShort: validity.tooShort,
    typeMismatch: validity.typeMismatch,
    valueMissing: validity.valueMissing,
    valid: validity.valid,
  };
}

export function getNativeValidity(input: ValidatableElement): ValidationResult {
  return {
    isInvalid: !input.validity.valid,
    validationDetails: getValidity(input),
    validationErrors: input.validationMessage ? [input.validationMessage] : [],
  };
}

function getFirstInvalidInput(form: HTMLFormElement): ValidatableElement | null {
  for (const element of Array.from(form.elements) as ValidatableElement[]) {
    if (element.validity?.valid === false) return element;
  }
  return null;
}

function asArray<T>(value: T | T[] | undefined): T[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function runValidate<T>(validate: ValidationFunction<T>, value: T): string[] {
  const result = validate(value);
  return result && typeof result !== 'boolean' ? asArray(result) : [];
}

function getValidationResult(errors: string[]): ValidationResult | null {
  return errors.length
    ? { isInvalid: true, validationErrors: errors, validationDetails: CUSTOM_VALIDITY_STATE }
    : null;
}

function isEqualValidation(a: ValidationResult | null, b: ValidationResult | null): boolean {
  if (a === b) return true;
  return (
    !!a &&
    !!b &&
    a.isInvalid === b.isInvalid &&
    a.validationErrors.length === b.validationErrors.length &&
    a.validationErrors.every((error, index) => error === b.validationErrors[index]) &&
    (Object.keys(a.validationDetails) as Array<keyof ValidationDetails>).every(
      (key) => b.validationDetails[key] === a.validationDetails[key],
    )
  );
}

/** Merges several validation results (used by groups such as CheckboxGroup). */
export function mergeValidation(...results: ValidationResult[]): ValidationResult {
  const errors = new Set<string>();
  let isInvalid = false;
  const validationDetails = { ...VALID_VALIDITY_STATE };
  for (const result of results) {
    for (const error of result.validationErrors) errors.add(error);
    isInvalid ||= result.isInvalid;
    for (const key of Object.keys(validationDetails) as Array<keyof ValidationDetails>) {
      validationDetails[key] ||= result.validationDetails[key];
    }
  }
  validationDetails.valid = !isInvalid;
  return { isInvalid, validationErrors: [...errors], validationDetails };
}

/** Resolves the content of a field's error message from its validation result. */
export function resolveErrorMessage(
  errorMessage: ErrorMessage | undefined,
  validation: ValidationResult,
): ComponentChildren {
  if (typeof errorMessage === 'function') return errorMessage(validation);
  if (errorMessage != null && errorMessage !== false) return errorMessage;
  return validation.validationErrors.length ? validation.validationErrors.join(' ') : null;
}
