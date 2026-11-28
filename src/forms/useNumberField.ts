/*
 * Portions adapted from React Aria (`useNumberField`, `useSpinButton`) and React Stately
 * (`useNumberFieldState`), Copyright 2020 Adobe, licensed under the Apache License 2.0.
 * Modified for Preact by preact-a11y contributors.
 */
import type {
  JSX,
  RefObject,
  TargetedClipboardEvent,
  TargetedEvent,
  TargetedFocusEvent,
  TargetedKeyboardEvent,
  TargetedMouseEvent,
  TargetedPointerEvent,
} from '../preactTypes';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useLocale } from '../i18n/I18nProvider';
import { useField, type AriaFieldProps } from './useField';
import { useFormReset } from './useFormReset';
import {
  useFormValidation,
  useFormValidationState,
  type FormValidationState,
  type Validation,
  type ValidationResult,
} from './useFormValidation';
import { clamp, handleDecimalOperation, NumberParser, snapValueToStep } from './numberParser';

export interface AriaNumberFieldProps extends AriaFieldProps, Validation<number> {
  value?: number | null;
  defaultValue?: number;
  minValue?: number;
  maxValue?: number;
  step?: number;
  isDisabled?: boolean;
  isReadOnly?: boolean;
  formatOptions?: Intl.NumberFormatOptions;
  /** Name of the hidden input that submits the numeric value with a form. */
  name?: string;
  /** The `id` of a `<form>` to associate the hidden input with. */
  form?: string;
  placeholder?: string;
  autoFocus?: boolean;
  /** Whether changing the value with the scroll wheel is disabled. */
  isWheelDisabled?: boolean;
  incrementAriaLabel?: string;
  decrementAriaLabel?: string;
  /**
   * Whether committed values snap to `step` and clamp to `minValue`/`maxValue` (`'snap'`), or are
   * kept and reported as range/step errors (`'validate'`).
   * @default 'snap'
   */
  commitBehavior?: 'snap' | 'validate';
  'aria-errormessage'?: string;
  /** Called with the committed value, or `null` when the field is cleared. */
  onChange?: (value: number | null) => void;
  onFocus?: (event: TargetedFocusEvent<HTMLInputElement>) => void;
  onBlur?: (event: TargetedFocusEvent<HTMLInputElement>) => void;
  onFocusChange?: (isFocused: boolean) => void;
  onKeyDown?: (event: TargetedKeyboardEvent<HTMLInputElement>) => void;
  onKeyUp?: (event: TargetedKeyboardEvent<HTMLInputElement>) => void;
}

export interface NumberFieldState extends FormValidationState {
  /** The committed numeric value, `NaN` when empty. */
  numberValue: number;
  /** The value parsed from the current text, `NaN` when it is not a number. */
  parsedValue: number;
  inputValue: string;
  canIncrement: boolean;
  canDecrement: boolean;
  increment(): void;
  decrement(): void;
  incrementToMax(): void;
  decrementToMin(): void;
  setNumberValue(value: number): void;
  setInputValue(value: string): void;
  /** Parses, snaps, and commits the text value (or `overrideValue`); returns the new value. */
  commit(overrideValue?: string): number;
  /** The value restored when the parent form is reset. */
  defaultNumberValue: number;
}

export interface NumberFieldAria extends ValidationResult {
  labelProps: JSX.LabelHTMLAttributes<HTMLLabelElement>;
  groupProps: JSX.HTMLAttributes<HTMLDivElement>;
  inputProps: JSX.InputHTMLAttributes<HTMLInputElement>;
  /** Props for a hidden input that submits the raw number; only rendered when `name` is set. */
  hiddenInputProps: JSX.InputHTMLAttributes<HTMLInputElement>;
  incrementButtonProps: JSX.ButtonHTMLAttributes<HTMLButtonElement>;
  decrementButtonProps: JSX.ButtonHTMLAttributes<HTMLButtonElement>;
  descriptionProps: JSX.HTMLAttributes<HTMLElement>;
  errorMessageProps: JSX.HTMLAttributes<HTMLElement>;
  state: NumberFieldState;
}

const INITIAL_STEP_DELAY_MOUSE = 400;
const INITIAL_STEP_DELAY_TOUCH = 600;
const STEP_DELAY = 60;

function formatKey(options: Intl.NumberFormatOptions | undefined): string {
  return options ? JSON.stringify(options) : '';
}

interface Draft {
  text: string;
  base: number;
  key: string;
}

function useNumberFieldState(props: AriaNumberFieldProps): NumberFieldState {
  const { minValue, maxValue, step, formatOptions, isDisabled, isReadOnly } = props;
  const commitBehavior = props.commitBehavior ?? 'snap';
  const { locale } = useLocale();
  const optionsKey = formatKey(formatOptions);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- keyed by value, not identity
  const parser = useMemo(() => new NumberParser(locale, formatOptions), [locale, optionsKey]);
  const [draft, setDraft] = useState<Draft | null>(null);
  // Keep formatting in the numbering system the user last typed (e.g. Arabic-Indic digits).
  const [numberingSystem, setNumberingSystem] = useState<string | undefined>(undefined);
  const formatter = useMemo(
    () =>
      new Intl.NumberFormat(locale, {
        ...formatOptions,
        ...(numberingSystem ? { numberingSystem } : {}),
      }),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- keyed by value, not identity
    [locale, optionsKey, numberingSystem],
  );
  const format = (value: number) => (Number.isNaN(value) ? '' : formatter.format(value));

  const snapValue = (value: number) =>
    step === undefined || Number.isNaN(step)
      ? clamp(value, minValue, maxValue)
      : snapValueToStep(value, minValue, maxValue, step);

  const controlled = props.value !== undefined;
  let controlledValue = props.value === null ? NaN : props.value;
  if (
    controlledValue !== undefined &&
    !Number.isNaN(controlledValue) &&
    commitBehavior === 'snap'
  ) {
    controlledValue = snapValue(controlledValue);
  }
  let defaultValue = props.defaultValue ?? NaN;
  if (!Number.isNaN(defaultValue) && commitBehavior === 'snap')
    defaultValue = snapValue(defaultValue);

  const [uncontrolled, setUncontrolled] = useState(defaultValue);
  const numberValue = controlled ? (controlledValue as number) : uncontrolled;
  const [initialValue] = useState(numberValue);
  const key = `${locale}|${optionsKey}`;
  // The draft only survives while the committed value and formatting are unchanged.
  const inputValue =
    draft && Object.is(draft.base, numberValue) && draft.key === key
      ? draft.text
      : format(numberValue);
  const parsedValue = useMemo(() => parser.parse(inputValue), [parser, inputValue]);

  const validation = useFormValidationState({ ...props, value: numberValue });

  let clampStep = step !== undefined && !Number.isNaN(step) ? step : 1;
  if (formatOptions?.style === 'percent' && (step === undefined || Number.isNaN(step))) {
    clampStep = 0.01;
  }

  const setNumberValue = (value: number) => {
    if (!controlled) setUncontrolled(value);
    setDraft(null);
    if (!Object.is(value, numberValue)) props.onChange?.(Number.isNaN(value) ? null : value);
  };

  const commit = (overrideValue?: string) => {
    const text = overrideValue ?? inputValue;
    const parsed = overrideValue === undefined ? parsedValue : parser.parse(text);
    if (!text.length) {
      setNumberValue(NaN);
      return NaN;
    }
    if (Number.isNaN(parsed)) {
      setDraft(null);
      return numberValue;
    }
    let next = commitBehavior === 'snap' ? snapValue(parsed) : parsed;
    // Round to the displayed precision so the value matches the text.
    next = parser.parse(format(next));
    const changed = !Object.is(next, numberValue);
    setNumberValue(next);
    if (changed) validation.commitValidation();
    return controlled ? numberValue : next;
  };

  const safeNextStep = (operation: '+' | '-', minMax = 0) => {
    const previous = parsedValue;
    if (Number.isNaN(previous)) {
      return snapValueToStep(Number.isNaN(minMax) ? 0 : minMax, minValue, maxValue, clampStep);
    }
    const snapped = snapValueToStep(previous, minValue, maxValue, clampStep);
    if ((operation === '+' && snapped > previous) || (operation === '-' && snapped < previous)) {
      return snapped;
    }
    return snapValueToStep(
      handleDecimalOperation(operation, previous, clampStep),
      minValue,
      maxValue,
      clampStep,
    );
  };

  const canIncrement =
    !isDisabled &&
    !isReadOnly &&
    (Number.isNaN(parsedValue) ||
      maxValue === undefined ||
      Number.isNaN(maxValue) ||
      snapValueToStep(parsedValue, minValue, maxValue, clampStep) > parsedValue ||
      handleDecimalOperation('+', parsedValue, clampStep) <= maxValue);
  const canDecrement =
    !isDisabled &&
    !isReadOnly &&
    (Number.isNaN(parsedValue) ||
      minValue === undefined ||
      Number.isNaN(minValue) ||
      snapValueToStep(parsedValue, minValue, maxValue, clampStep) < parsedValue ||
      handleDecimalOperation('-', parsedValue, clampStep) >= minValue);

  return {
    ...validation,
    numberValue,
    parsedValue,
    inputValue,
    canIncrement,
    canDecrement,
    increment() {
      setNumberValue(safeNextStep('+', minValue));
      validation.commitValidation();
    },
    decrement() {
      setNumberValue(safeNextStep('-', maxValue));
      validation.commitValidation();
    },
    incrementToMax() {
      if (maxValue == null) return;
      setNumberValue(snapValueToStep(maxValue, minValue, maxValue, clampStep));
      validation.commitValidation();
    },
    decrementToMin() {
      if (minValue == null) return;
      setNumberValue(minValue);
      validation.commitValidation();
    },
    setNumberValue,
    setInputValue(text) {
      setDraft({ text, base: numberValue, key });
      if (/\p{Nd}/u.test(text)) {
        const system = parser.getNumberingSystem(text);
        if (system !== (numberingSystem ?? formatter.resolvedOptions().numberingSystem)) {
          setNumberingSystem(system);
        }
      }
    },
    commit,
    defaultNumberValue: Number.isNaN(defaultValue) ? initialValue : defaultValue,
  };
}

function preventContextMenu(event: Event) {
  event.preventDefault();
}

/** Repeats `action` while a step button is held, like a native spin button. */
function useStepButton(
  action: () => void,
  canStep: boolean,
  inputRef: RefObject<HTMLInputElement | null> | undefined,
) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef({ action, canStep });
  latest.current = { action, canStep };
  const active = useRef<{ type: string; spun: boolean; cleanup: () => void } | null>(null);
  const ignoreClick = useRef(false);

  const stopTimer = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
  };
  const end = () => {
    stopTimer();
    active.current?.cleanup();
    active.current = null;
  };
  useEffect(() => end, []);
  // Stop when the boundary is reached while spinning.
  useEffect(() => {
    if (!canStep) stopTimer();
  }, [canStep]);

  const spin = (delay: number) => {
    stopTimer();
    timer.current = setTimeout(() => {
      if (!latest.current.canStep) return;
      if (active.current) active.current.spun = true;
      latest.current.action();
      spin(STEP_DELAY);
    }, delay);
  };

  return {
    onPointerDown(event: TargetedPointerEvent<HTMLButtonElement>) {
      if (event.button !== 0 || !latest.current.canStep || active.current) return;
      const button = event.currentTarget;
      const pointerId = event.pointerId;
      const type = event.pointerType || 'mouse';
      ignoreClick.current = true;
      const onUp = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== pointerId) return;
        const state = active.current;
        end();
        // Touch steps on release over the button, unless holding already spun the value.
        const target = upEvent.target;
        const isOver =
          upEvent.type === 'pointerup' && target instanceof Node && button.contains(target);
        if (state?.type === 'touch' && !state.spun && isOver && latest.current.canStep) {
          latest.current.action();
        }
      };
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
      window.addEventListener('contextmenu', preventContextMenu);
      active.current = {
        type,
        spun: false,
        cleanup() {
          window.removeEventListener('pointerup', onUp, true);
          window.removeEventListener('pointercancel', onUp, true);
          window.removeEventListener('contextmenu', preventContextMenu);
        },
      };
      if (type === 'touch') {
        // Focus the button rather than the input so the virtual keyboard stays closed.
        button.focus();
        spin(INITIAL_STEP_DELAY_TOUCH);
      } else {
        if (inputRef?.current && document.activeElement !== inputRef.current) {
          inputRef.current.focus();
        }
        latest.current.action();
        spin(INITIAL_STEP_DELAY_MOUSE);
      }
    },
    onMouseDown(event: TargetedMouseEvent<HTMLButtonElement>) {
      // Keep focus in the input.
      event.preventDefault();
    },
    onClick(event: TargetedMouseEvent<HTMLButtonElement>) {
      // Pointer presses already stepped; keyboard and virtual clicks step here.
      if (ignoreClick.current && event.detail !== 0) {
        ignoreClick.current = false;
        return;
      }
      ignoreClick.current = false;
      if (latest.current.canStep) latest.current.action();
    },
  };
}

/**
 * Provides the behavior and accessibility implementation for a number field: locale-aware
 * parsing and formatting, spin button keyboard support, step buttons with press-and-hold,
 * scroll wheel stepping, snapping and clamping on commit, validation, and form integration.
 */
export function useNumberField(
  props: AriaNumberFieldProps = {},
  inputRef?: RefObject<HTMLInputElement | null>,
): NumberFieldAria {
  const {
    isDisabled,
    isReadOnly,
    isRequired,
    minValue,
    maxValue,
    formatOptions,
    validationBehavior = 'aria',
  } = props;
  const state = useNumberFieldState(props);
  const { locale } = useLocale();
  const { isInvalid, validationErrors, validationDetails } = state.displayValidation;
  const { fieldProps, labelProps, descriptionProps, errorMessageProps } = useField({
    ...props,
    isInvalid,
    isRequired: isRequired && validationBehavior === 'aria',
    errorMessage:
      props.errorMessage ?? (validationErrors.length ? validationErrors.join(' ') : undefined),
  });
  const inputId = fieldProps.id;
  const isInteractive = !isDisabled && !isReadOnly;

  useFormReset(inputRef, state.defaultNumberValue, state.setNumberValue);
  useFormValidation(props, state, inputRef);
  useNativeRangeValidation(state, props, inputRef);

  const [isFocusWithin, setFocusWithin] = useState(false);
  const hiddenInputRef = useRef<HTMLInputElement>(null);

  // Scroll wheel steps the value while the field has focus.
  const wheelHandler = useRef<(event: WheelEvent) => void>(() => {});
  wheelHandler.current = (event: WheelEvent) => {
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    event.preventDefault();
    if (event.deltaY > 0) state.increment();
    else if (event.deltaY < 0) state.decrement();
  };
  const wheelEnabled = !props.isWheelDisabled && isInteractive && isFocusWithin;
  useEffect(() => {
    const input = inputRef?.current;
    if (!input || !wheelEnabled) return;
    const listener = (event: WheelEvent) => wheelHandler.current(event);
    input.addEventListener('wheel', listener, { passive: false });
    return () => input.removeEventListener('wheel', listener);
  }, [inputRef, wheelEnabled]);

  const textValueFormatter = useMemo(
    () => new Intl.NumberFormat(locale, { ...formatOptions, currencySign: undefined }),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- keyed by value, not identity
    [locale, formatKey(formatOptions)],
  );
  const textValue = Number.isNaN(state.parsedValue)
    ? ''
    : textValueFormatter.format(state.parsedValue);
  const ariaTextValue = textValue === '' ? 'Empty' : textValue.replace('-', '−');

  const parser = useMemo(
    () => new NumberParser(locale, formatOptions),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- keyed by value, not identity
    [locale, formatKey(formatOptions)],
  );

  const increment = useStepButton(state.increment, state.canIncrement, inputRef);
  const decrement = useStepButton(state.decrement, state.canDecrement, inputRef);

  const fieldLabel = props['aria-label'] || (typeof props.label === 'string' ? props.label : '');
  const buttonLabelledby = fieldLabel
    ? undefined
    : props.label != null
      ? labelProps.id
      : props['aria-labelledby'];
  const incrementId = `${inputId}-increment`;
  const decrementId = `${inputId}-decrement`;

  function buttonProps(direction: 'increase' | 'decrease') {
    const isIncrement = direction === 'increase';
    const customLabel = isIncrement ? props.incrementAriaLabel : props.decrementAriaLabel;
    const verb = isIncrement ? 'Increase' : 'Decrease';
    const canStep = isIncrement ? state.canIncrement : state.canDecrement;
    const id = isIncrement ? incrementId : decrementId;
    return {
      ...(isIncrement ? increment : decrement),
      type: 'button' as const,
      id: buttonLabelledby && !customLabel ? id : undefined,
      tabIndex: -1,
      // Stays focusable while disabled so focus is not lost when a boundary is reached.
      'aria-disabled': !canStep || undefined,
      'aria-label': customLabel || `${verb} ${fieldLabel}`.trim(),
      'aria-labelledby': buttonLabelledby && !customLabel ? `${id} ${buttonLabelledby}` : undefined,
      'aria-controls': inputId,
    } satisfies JSX.ButtonHTMLAttributes<HTMLButtonElement>;
  }

  const inputProps = {
    ...fieldProps,
    role: 'spinbutton' as const,
    type: 'text' as const,
    inputMode: getInputMode(minValue, textValueFormatter),
    autoComplete: 'off',
    autoCorrect: 'off',
    spellcheck: false,
    autoFocus: props.autoFocus,
    placeholder: props.placeholder,
    value: state.inputValue,
    disabled: isDisabled,
    readOnly: isReadOnly,
    required: (isRequired && validationBehavior === 'native') || undefined,
    'aria-errormessage': props['aria-errormessage'],
    'aria-readonly': isReadOnly || undefined,
    'aria-valuemin': minValue,
    'aria-valuemax': maxValue,
    'aria-valuenow': Number.isNaN(state.parsedValue) ? undefined : state.parsedValue,
    'aria-valuetext': ariaTextValue,
    onInput(event: TargetedEvent<HTMLInputElement, Event>) {
      const input = event.currentTarget;
      if (parser.isValidPartialNumber(input.value, minValue)) {
        state.setInputValue(input.value);
        return;
      }
      // Reject characters that can never form a number; Preact won't re-render unchanged state.
      const caret = Math.max(0, (input.selectionStart ?? 0) - 1);
      input.value = state.inputValue;
      input.setSelectionRange?.(caret, caret);
    },
    onPaste(event: TargetedClipboardEvent<HTMLInputElement>) {
      const input = event.currentTarget;
      const selectsAll =
        (input.selectionEnd ?? -1) - (input.selectionStart ?? 0) === input.value.length;
      if (!selectsAll) return;
      event.preventDefault();
      state.commit(event.clipboardData?.getData?.('text/plain')?.trim() ?? '');
    },
    onFocus(event: TargetedFocusEvent<HTMLInputElement>) {
      props.onFocus?.(event);
      props.onFocusChange?.(true);
    },
    onBlur(event: TargetedFocusEvent<HTMLInputElement>) {
      state.commit();
      props.onBlur?.(event);
      props.onFocusChange?.(false);
    },
    onKeyDown(event: TargetedKeyboardEvent<HTMLInputElement>) {
      if (isInteractive && !event.isComposing) {
        let handled = true;
        if (event.key === 'ArrowUp' || event.key === 'PageUp') state.increment();
        else if (event.key === 'ArrowDown' || event.key === 'PageDown') state.decrement();
        else if (event.key === 'Home' && minValue != null) state.decrementToMin();
        else if (event.key === 'End' && maxValue != null) state.incrementToMax();
        else if (event.key === 'Enter') {
          // Commit before the form's implicit submission reads the value.
          const committed = state.commit();
          state.commitValidation();
          // Preact renders asynchronously; sync the submitted value for implicit submission.
          if (hiddenInputRef.current) {
            hiddenInputRef.current.value = Number.isNaN(committed) ? '' : String(committed);
          }
          // Range validation normally runs after render, which is too late to block the form's
          // implicit submission on Enter; check the committed value now.
          if (props.commitBehavior === 'validate' && validationBehavior === 'native') {
            const range = checkNumberRange(committed, minValue, maxValue, props.step);
            if (range && !range.validity.valid) {
              event.currentTarget.setCustomValidity(range.validationMessage);
            }
          }
          handled = false;
        } else handled = false;
        if (handled) event.preventDefault();
      }
      props.onKeyDown?.(event);
    },
    onKeyUp: props.onKeyUp,
  } satisfies JSX.InputHTMLAttributes<HTMLInputElement>;

  return {
    labelProps,
    descriptionProps,
    errorMessageProps,
    groupProps: {
      role: 'group',
      'aria-disabled': isDisabled || undefined,
      'aria-invalid': isInvalid || undefined,
      onfocusin() {
        setFocusWithin(true);
      },
      onfocusout(event: TargetedFocusEvent<HTMLDivElement>) {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setFocusWithin(false);
        }
      },
    },
    inputProps,
    hiddenInputProps: {
      type: 'hidden',
      name: props.name,
      form: props.form,
      disabled: isDisabled,
      value: Number.isNaN(state.numberValue) ? '' : String(state.numberValue),
      ref: hiddenInputRef,
    } as JSX.InputHTMLAttributes<HTMLInputElement>,
    incrementButtonProps: buttonProps('increase'),
    decrementButtonProps: buttonProps('decrease'),
    isInvalid,
    validationErrors,
    validationDetails,
    state,
  };
}

function getInputMode(
  minValue: number | undefined,
  formatter: Intl.NumberFormat,
): JSX.InputHTMLAttributes['inputMode'] {
  const hasDecimals = (formatter.resolvedOptions().maximumFractionDigits ?? 0) > 0;
  const hasNegative = minValue === undefined || Number.isNaN(minValue) || minValue < 0;
  const userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  // iOS numeric keyboards have no minus key; Android decimal keyboards may lack one.
  if (/iPhone/.test(userAgent)) return hasNegative ? 'text' : hasDecimals ? 'decimal' : 'numeric';
  if (/Android/.test(userAgent))
    return hasNegative ? 'numeric' : hasDecimals ? 'decimal' : 'numeric';
  return hasDecimals ? 'decimal' : 'numeric';
}

let numberInput: HTMLInputElement | null = null;

/** Checks a value against min/max/step with a native number input's constraint validation. */
function checkNumberRange(
  value: number,
  minValue: number | undefined,
  maxValue: number | undefined,
  step: number | undefined,
): HTMLInputElement | null {
  if (typeof document === 'undefined') return null;
  numberInput ??= Object.assign(document.createElement('input'), { type: 'number' });
  numberInput.min = minValue != null && !Number.isNaN(minValue) ? String(minValue) : '';
  numberInput.max = maxValue != null && !Number.isNaN(maxValue) ? String(maxValue) : '';
  numberInput.step = step != null && !Number.isNaN(step) ? String(step) : '';
  numberInput.value = Number.isNaN(value) ? '' : String(value);
  return numberInput;
}

/** With `commitBehavior="validate"`, reports range and step mismatches like `<input type=number>`. */
function useNativeRangeValidation(
  state: NumberFieldState,
  props: AriaNumberFieldProps,
  inputRef: RefObject<HTMLInputElement | null> | undefined,
) {
  const { commitBehavior, validationBehavior, minValue, maxValue, step } = props;
  useLayoutEffect(() => {
    const input = inputRef?.current;
    if (commitBehavior !== 'validate' || state.realtimeValidation.isInvalid || !input) return;
    if (input.disabled) return;
    const range = checkNumberRange(state.numberValue, minValue, maxValue, step);
    if (!range) return;
    const valid = input.validity.valid && range.validity.valid;
    const message = input.validationMessage || range.validationMessage;
    state.updateValidation({
      isInvalid: !valid,
      validationErrors: message ? [message] : [],
      validationDetails: {
        badInput: input.validity.badInput,
        customError: input.validity.customError,
        patternMismatch: input.validity.patternMismatch,
        rangeOverflow: range.validity.rangeOverflow,
        rangeUnderflow: range.validity.rangeUnderflow,
        stepMismatch: range.validity.stepMismatch,
        tooLong: input.validity.tooLong,
        tooShort: input.validity.tooShort,
        typeMismatch: input.validity.typeMismatch,
        valueMissing: input.validity.valueMissing,
        valid,
      },
    });
    if (validationBehavior === 'native' && !range.validity.valid) {
      input.setCustomValidity(range.validationMessage);
    }
  });
}
