import type { ComponentChildren, Ref } from 'preact';
import type { JSX } from '../preactTypes';
import { useRef } from 'preact/hooks';
import { useComponentValidationBehavior } from '../forms/Form';
import { splitProps, TEXT_FIELD_KEYS } from '../forms/splitProps';
import { resolveErrorMessage, type ValidationResult } from '../forms/useFormValidation';
import { useNumberField, type AriaNumberFieldProps } from '../forms/useNumberField';
import { useSearchField, type AriaSearchFieldProps } from '../forms/useSearchField';
import { mergeRefs } from '../utils/mergeRefs';

function ErrorMessage({
  props,
  validation,
  className,
  errorMessage,
}: {
  props: JSX.HTMLAttributes<HTMLElement>;
  validation: ValidationResult;
  className?: string;
  errorMessage: AriaSearchFieldProps['errorMessage'];
}) {
  if (!validation.isInvalid) return null;
  const content = resolveErrorMessage(errorMessage, validation);
  if (content == null || content === false) return null;
  return (
    <div {...props} className={className}>
      {content}
    </div>
  );
}

const SEARCH_FIELD_KEYS = [
  ...TEXT_FIELD_KEYS,
  'onSubmit',
  'onClear',
  'clearButtonAriaLabel',
] as const;

export interface SearchFieldProps
  extends
    AriaSearchFieldProps,
    Omit<
      JSX.InputHTMLAttributes<HTMLInputElement>,
      | keyof AriaSearchFieldProps
      | 'children'
      | 'disabled'
      | 'readOnly'
      | 'required'
      | 'ref'
      | 'spellcheck'
    > {
  className?: string;
  elementRef?: Ref<HTMLInputElement>;
  inputClassName?: string;
  labelClassName?: string;
  clearButtonClassName?: string;
  descriptionClassName?: string;
  errorMessageClassName?: string;
  /** Content of the clear button. @default '×' */
  clearButtonContent?: ComponentChildren;
}

/** A search input with Escape-to-clear, Enter-to-submit, and a clear button. */
export function SearchField({
  className,
  elementRef,
  inputClassName,
  labelClassName,
  clearButtonClassName,
  descriptionClassName,
  errorMessageClassName,
  clearButtonContent = '×',
  ...props
}: SearchFieldProps) {
  const [fieldProps, inputDOMProps] = splitProps(props, SEARCH_FIELD_KEYS);
  const validationBehavior = useComponentValidationBehavior(fieldProps.validationBehavior);
  const localRef = useRef<HTMLInputElement>(null);
  const field = useSearchField({ ...fieldProps, validationBehavior }, localRef);

  return (
    <div
      className={className}
      data-disabled={fieldProps.isDisabled || undefined}
      data-empty={field.isEmpty || undefined}
      data-invalid={field.isInvalid || undefined}
      data-readonly={fieldProps.isReadOnly || undefined}
      data-required={fieldProps.isRequired || undefined}
    >
      {fieldProps.label != null && (
        <label {...field.labelProps} className={labelClassName}>
          {fieldProps.label}
        </label>
      )}
      <input
        {...(inputDOMProps as JSX.InputHTMLAttributes<HTMLInputElement>)}
        {...field.inputProps}
        className={inputClassName}
        ref={mergeRefs(localRef, elementRef)}
      />
      <button {...field.clearButtonProps} className={clearButtonClassName}>
        {clearButtonContent}
      </button>
      {fieldProps.description != null && (
        <div {...field.descriptionProps} className={descriptionClassName}>
          {fieldProps.description}
        </div>
      )}
      <ErrorMessage
        className={errorMessageClassName}
        errorMessage={fieldProps.errorMessage}
        props={field.errorMessageProps}
        validation={field}
      />
    </div>
  );
}

const NUMBER_FIELD_KEYS = [
  'id',
  'label',
  'description',
  'errorMessage',
  'isInvalid',
  'isRequired',
  'isDisabled',
  'isReadOnly',
  'validationState',
  'validationBehavior',
  'validate',
  'value',
  'defaultValue',
  'minValue',
  'maxValue',
  'step',
  'formatOptions',
  'name',
  'form',
  'placeholder',
  'autoFocus',
  'isWheelDisabled',
  'incrementAriaLabel',
  'decrementAriaLabel',
  'commitBehavior',
  'labelElementType',
  'aria-label',
  'aria-labelledby',
  'aria-describedby',
  'aria-details',
  'aria-errormessage',
  'onChange',
  'onFocus',
  'onBlur',
  'onFocusChange',
  'onKeyDown',
  'onKeyUp',
] as const;

export interface NumberFieldProps
  extends
    AriaNumberFieldProps,
    Omit<
      JSX.InputHTMLAttributes<HTMLInputElement>,
      | keyof AriaNumberFieldProps
      | 'children'
      | 'disabled'
      | 'readOnly'
      | 'required'
      | 'ref'
      | 'role'
      | 'type'
    > {
  className?: string;
  elementRef?: Ref<HTMLInputElement>;
  inputClassName?: string;
  labelClassName?: string;
  groupClassName?: string;
  incrementButtonClassName?: string;
  decrementButtonClassName?: string;
  descriptionClassName?: string;
  errorMessageClassName?: string;
  /** Content of the increment button. @default '+' */
  incrementButtonContent?: ComponentChildren;
  /** Content of the decrement button. @default '−' */
  decrementButtonContent?: ComponentChildren;
}

/**
 * A localized number input with spin button keyboard support and step buttons. When `name` is
 * set, the numeric value is submitted through a hidden input.
 */
export function NumberField({
  className,
  elementRef,
  inputClassName,
  labelClassName,
  groupClassName,
  incrementButtonClassName,
  decrementButtonClassName,
  descriptionClassName,
  errorMessageClassName,
  incrementButtonContent = '+',
  decrementButtonContent = '−',
  ...props
}: NumberFieldProps) {
  const [fieldProps, inputDOMProps] = splitProps(props, NUMBER_FIELD_KEYS);
  const validationBehavior = useComponentValidationBehavior(fieldProps.validationBehavior);
  const localRef = useRef<HTMLInputElement>(null);
  const field = useNumberField({ ...fieldProps, validationBehavior }, localRef);

  return (
    <div
      className={className}
      data-disabled={fieldProps.isDisabled || undefined}
      data-invalid={field.isInvalid || undefined}
      data-readonly={fieldProps.isReadOnly || undefined}
      data-required={fieldProps.isRequired || undefined}
    >
      {fieldProps.label != null && (
        <label {...field.labelProps} className={labelClassName}>
          {fieldProps.label}
        </label>
      )}
      <div {...field.groupProps} className={groupClassName}>
        <button {...field.decrementButtonProps} className={decrementButtonClassName}>
          {decrementButtonContent}
        </button>
        <input
          {...(inputDOMProps as JSX.InputHTMLAttributes<HTMLInputElement>)}
          {...field.inputProps}
          className={inputClassName}
          ref={mergeRefs(localRef, elementRef)}
        />
        <button {...field.incrementButtonProps} className={incrementButtonClassName}>
          {incrementButtonContent}
        </button>
      </div>
      {fieldProps.name != null && <input {...field.hiddenInputProps} />}
      {fieldProps.description != null && (
        <div {...field.descriptionProps} className={descriptionClassName}>
          {fieldProps.description}
        </div>
      )}
      <ErrorMessage
        className={errorMessageClassName}
        errorMessage={fieldProps.errorMessage}
        props={field.errorMessageProps}
        validation={field}
      />
    </div>
  );
}
