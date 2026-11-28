import { createContext } from 'preact';
import type { ComponentChildren, Ref } from 'preact';
import type { JSX } from '../preactTypes';
import { useContext, useRef } from 'preact/hooks';
import { useComponentValidationBehavior } from '../forms/Form';
import { resolveErrorMessage } from '../forms/useFormValidation';
import { useRadio, type AriaRadioProps } from '../hooks/useRadio';
import {
  useRadioGroup,
  type AriaRadioGroupProps,
  type RadioGroupState,
} from '../hooks/useRadioGroup';
import { mergeRefs } from '../utils/mergeRefs';
import { mergeProps } from '../utils/mergeProps';

const RadioGroupContext = /* @__PURE__ */ createContext<RadioGroupState | null>(null);

export interface RadioGroupProps
  extends
    Omit<AriaRadioGroupProps, 'value' | 'defaultValue' | 'onFocus' | 'onBlur'>,
    Omit<
      JSX.HTMLAttributes<HTMLDivElement>,
      keyof AriaRadioGroupProps | 'defaultValue' | 'onChange'
    > {
  children: ComponentChildren;
  value?: string | null;
  defaultValue?: string | null;
  onChange?: (value: string) => void;
  onFocus?: AriaRadioGroupProps['onFocus'];
  onBlur?: AriaRadioGroupProps['onBlur'];
}

/** An unstyled radio group with roving tab index, arrow-key navigation, and form validation. */
export function RadioGroup({
  children,
  label,
  description,
  errorMessage,
  isInvalid,
  validationState,
  isRequired,
  isDisabled,
  isReadOnly,
  orientation = 'vertical',
  name,
  form,
  id,
  validate,
  validationBehavior,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  'aria-describedby': ariaDescribedby,
  'aria-details': ariaDetails,
  'aria-errormessage': ariaErrormessage,
  value,
  defaultValue,
  onChange,
  onFocus,
  onBlur,
  onFocusChange,
  ...domProps
}: RadioGroupProps) {
  const behavior = useComponentValidationBehavior(validationBehavior);
  const result = useRadioGroup({
    label,
    description,
    errorMessage,
    isInvalid,
    validationState,
    isRequired,
    isDisabled,
    isReadOnly,
    orientation,
    name,
    form,
    id,
    validate,
    validationBehavior: behavior,
    value,
    defaultValue,
    onChange,
    onFocus,
    onBlur,
    onFocusChange,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledby,
    'aria-describedby': ariaDescribedby,
    'aria-details': ariaDetails,
    'aria-errormessage': ariaErrormessage,
  });
  const error = result.isInvalid
    ? resolveErrorMessage(errorMessage, {
        isInvalid: result.isInvalid,
        validationErrors: result.validationErrors,
        validationDetails: result.validationDetails,
      })
    : null;

  return (
    <div
      {...mergeProps<Record<string, unknown>>(
        domProps as Record<string, unknown>,
        result.radioGroupProps as Record<string, unknown>,
      )}
      data-disabled={isDisabled || undefined}
      data-invalid={result.isInvalid || undefined}
      data-orientation={orientation}
      data-readonly={isReadOnly || undefined}
      data-required={isRequired || undefined}
    >
      {label != null && <span {...result.labelProps}>{label}</span>}
      <RadioGroupContext.Provider value={result.state}>{children}</RadioGroupContext.Provider>
      {description != null && <div {...result.descriptionProps}>{description}</div>}
      {error != null && error !== false && <div {...result.errorMessageProps}>{error}</div>}
    </div>
  );
}

export interface RadioProps
  extends
    Omit<AriaRadioProps, 'name' | 'onFocus'>,
    Omit<
      JSX.InputHTMLAttributes<HTMLInputElement>,
      keyof AriaRadioProps | 'checked' | 'children' | 'type'
    > {
  children: ComponentChildren;
  className?: string;
  elementRef?: Ref<HTMLInputElement>;
  inputClassName?: string;
  name?: string;
}

/** A radio button. Inside a `RadioGroup` it uses the group's name, selection, and validation. */
export function Radio({
  children,
  className,
  elementRef,
  inputClassName,
  value,
  name,
  form,
  id,
  isSelected,
  defaultSelected,
  isDisabled,
  isReadOnly,
  isRequired,
  onChange,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  'aria-describedby': ariaDescribedby,
  ...inputDOMProps
}: RadioProps) {
  const group = useContext(RadioGroupContext);
  const localRef = useRef<HTMLInputElement>(null);
  const result = useRadio(
    {
      value,
      name,
      form,
      id,
      isSelected,
      defaultSelected,
      isDisabled,
      isReadOnly,
      isRequired,
      onChange,
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledby,
      'aria-describedby': ariaDescribedby,
    },
    group ?? undefined,
    localRef,
  );

  return (
    <label
      className={className}
      data-disabled={result.isDisabled || undefined}
      data-invalid={group?.isInvalid || undefined}
      data-readonly={result.isReadOnly || undefined}
      data-required={(group ? group.isRequired : isRequired) || undefined}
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
  );
}
