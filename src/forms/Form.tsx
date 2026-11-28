/*
 * Portions adapted from React Aria Components (`Form`, `FieldError`), Copyright 2023 Adobe,
 * licensed under the Apache License 2.0. Modified for Preact by preact-a11y contributors.
 */
import { createContext } from 'preact';
import type { ComponentChildren, Ref } from 'preact';
import { useContext } from 'preact/hooks';
import type { JSX } from '../preactTypes';
import {
  FormValidationContext,
  type ValidationBehavior,
  type ValidationErrors,
  type ValidationResult,
} from './useFormValidation';

export interface FormContextValue {
  validationBehavior?: ValidationBehavior;
}

/** Provides the default `validationBehavior` for fields rendered inside a `<Form>`. */
export const FormContext = /* @__PURE__ */ createContext<FormContextValue | null>(null);

/**
 * Returns the validation behavior for a component: the explicit prop, then the nearest `<Form>`,
 * then `'native'` (the React Aria Components default).
 */
export function useComponentValidationBehavior(
  validationBehavior: ValidationBehavior | undefined,
): ValidationBehavior {
  const form = useContext(FormContext);
  return validationBehavior ?? form?.validationBehavior ?? 'native';
}

export interface FormProps extends Omit<JSX.HTMLAttributes<HTMLFormElement>, 'ref'> {
  children?: ComponentChildren;
  /** Server-side validation errors keyed by field name. */
  validationErrors?: ValidationErrors;
  /**
   * Whether to use native HTML form validation to block submission of invalid values, or mark
   * fields as required or invalid via ARIA only.
   * @default 'native'
   */
  validationBehavior?: ValidationBehavior;
  elementRef?: Ref<HTMLFormElement>;
}

/** A form that provides server validation errors and a validation behavior to its fields. */
export function Form({
  children,
  validationErrors,
  validationBehavior = 'native',
  elementRef,
  ...domProps
}: FormProps) {
  return (
    <form noValidate={validationBehavior !== 'native'} {...domProps} ref={elementRef}>
      <FormContext.Provider value={{ validationBehavior }}>
        <FormValidationContext.Provider value={validationErrors ?? {}}>
          {children}
        </FormValidationContext.Provider>
      </FormContext.Provider>
    </form>
  );
}

/** Provides the validation result of the enclosing field to `<FieldError>`. */
export const FieldErrorContext = /* @__PURE__ */ createContext<ValidationResult | null>(null);

export interface FieldErrorProps extends Omit<
  JSX.HTMLAttributes<HTMLElement>,
  'children' | 'className'
> {
  children?: ComponentChildren | ((validation: ValidationResult) => ComponentChildren);
  className?: string | ((validation: ValidationResult) => string);
  /** @default 'span' */
  elementType?: 'div' | 'span';
}

/** Displays the validation errors of the enclosing field. Renders nothing while it is valid. */
export function FieldError({
  children,
  className,
  elementType = 'span',
  ...props
}: FieldErrorProps) {
  const validation = useContext(FieldErrorContext);
  if (!validation?.isInvalid) return null;
  const content =
    typeof children === 'function'
      ? children(validation)
      : (children ??
        (validation.validationErrors.length ? validation.validationErrors.join(' ') : null));
  if (content == null) return null;
  const Element = elementType;
  return (
    <Element
      data-invalid
      {...props}
      className={typeof className === 'function' ? className(validation) : className}
    >
      {content}
    </Element>
  );
}
