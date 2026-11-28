import type { Ref } from 'preact';
import type { JSX } from '../preactTypes';
import { useRef } from 'preact/hooks';
import { useComponentValidationBehavior } from '../forms/Form';
import { splitProps, TEXT_FIELD_KEYS } from '../forms/splitProps';
import { resolveErrorMessage } from '../forms/useFormValidation';
import { useTextField, type AriaTextFieldProps } from '../forms/useTextField';
import { mergeRefs } from '../utils/mergeRefs';

export interface TextFieldProps
  extends
    AriaTextFieldProps,
    Omit<
      JSX.InputHTMLAttributes<HTMLInputElement>,
      | keyof AriaTextFieldProps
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
  descriptionClassName?: string;
  errorMessageClassName?: string;
}

/**
 * A text field with a label, help text, and native or ARIA validation. Defaults to
 * `validationBehavior="native"` (or the value of the nearest `<Form>`).
 */
export function TextField({
  className,
  elementRef,
  inputClassName,
  labelClassName,
  descriptionClassName,
  errorMessageClassName,
  ...props
}: TextFieldProps) {
  const [fieldProps, inputDOMProps] = splitProps(props, TEXT_FIELD_KEYS);
  const validationBehavior = useComponentValidationBehavior(fieldProps.validationBehavior);
  const localRef = useRef<HTMLInputElement>(null);
  const field = useTextField({ ...fieldProps, validationBehavior }, localRef);
  const validation = {
    isInvalid: field.isInvalid,
    validationErrors: field.validationErrors,
    validationDetails: field.validationDetails,
  };
  const errorMessage = field.isInvalid
    ? resolveErrorMessage(fieldProps.errorMessage, validation)
    : null;

  return (
    <div
      className={className}
      data-disabled={fieldProps.isDisabled || undefined}
      data-empty={field.value === '' || undefined}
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
      {fieldProps.description != null && (
        <div {...field.descriptionProps} className={descriptionClassName}>
          {fieldProps.description}
        </div>
      )}
      {errorMessage != null && errorMessage !== false && (
        <div {...field.errorMessageProps} className={errorMessageClassName}>
          {errorMessage}
        </div>
      )}
    </div>
  );
}
