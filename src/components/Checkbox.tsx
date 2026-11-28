import type { ComponentChildren, Ref } from 'preact';
import type { JSX } from '../preactTypes';
import { useRef } from 'preact/hooks';
import { useComponentValidationBehavior } from '../forms/Form';
import { resolveErrorMessage } from '../forms/useFormValidation';
import { useCheckbox, type AriaCheckboxProps } from '../hooks/useCheckbox';
import { mergeRefs } from '../utils/mergeRefs';

export interface CheckboxProps
  extends
    AriaCheckboxProps,
    Omit<
      JSX.InputHTMLAttributes<HTMLInputElement>,
      keyof AriaCheckboxProps | 'checked' | 'children' | 'type'
    > {
  children?: ComponentChildren;
  className?: string;
  elementRef?: Ref<HTMLInputElement>;
  inputClassName?: string;
}

/** An unstyled checkbox built on a native `<input type="checkbox">` wrapped in a `<label>`. */
export function Checkbox({
  children,
  className,
  elementRef,
  inputClassName,
  id,
  isSelected,
  defaultSelected,
  isIndeterminate,
  isDisabled,
  isReadOnly,
  isRequired,
  isInvalid,
  validationState,
  validationBehavior,
  validate,
  name,
  value,
  form,
  description,
  errorMessage,
  onChange,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  'aria-describedby': ariaDescribedby,
  'aria-details': ariaDetails,
  'aria-errormessage': ariaErrormessage,
  'aria-controls': ariaControls,
  ...inputDOMProps
}: CheckboxProps) {
  const localRef = useRef<HTMLInputElement>(null);
  const behavior = useComponentValidationBehavior(validationBehavior);
  const result = useCheckbox(
    {
      id,
      isSelected,
      defaultSelected,
      isIndeterminate,
      isDisabled,
      isReadOnly,
      isRequired,
      isInvalid,
      validationState,
      validationBehavior: behavior,
      validate,
      name,
      value,
      form,
      description,
      errorMessage,
      onChange,
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledby,
      'aria-describedby': ariaDescribedby,
      'aria-details': ariaDetails,
      'aria-errormessage': ariaErrormessage,
      'aria-controls': ariaControls,
    },
    localRef,
  );
  const error = result.isInvalid
    ? resolveErrorMessage(errorMessage, {
        isInvalid: result.isInvalid,
        validationErrors: result.validationErrors,
        validationDetails: result.validationDetails,
      })
    : null;

  return (
    <>
      <label
        className={className}
        data-disabled={result.isDisabled || undefined}
        data-indeterminate={isIndeterminate || undefined}
        data-invalid={result.isInvalid || undefined}
        data-readonly={result.isReadOnly || undefined}
        data-required={isRequired || undefined}
        data-selected={result.isSelected || undefined}
      >
        <input
          {...inputDOMProps}
          {...result.inputProps}
          className={inputClassName}
          ref={mergeRefs(localRef, elementRef)}
        />
        {children}
      </label>
      {description != null && <div {...result.descriptionProps}>{description}</div>}
      {error != null && error !== false && <div {...result.errorMessageProps}>{error}</div>}
    </>
  );
}
