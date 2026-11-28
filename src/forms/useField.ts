import type { ComponentChildren } from 'preact';
import type { JSX } from '../preactTypes';
import { useId } from 'preact/hooks';
import type { ValidationResult } from './useFormValidation';

export interface AriaFieldProps {
  id?: string;
  label?: ComponentChildren;
  description?: ComponentChildren;
  /**
   * An error message for the field. A function receives the current validation result. The error
   * message is only referenced by `aria-describedby` while the field is invalid.
   */
  errorMessage?: ComponentChildren | ((validation: ValidationResult) => ComponentChildren);
  isInvalid?: boolean;
  isRequired?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-details'?: string;
  /**
   * The element type used to render the label. `htmlFor` is only added for `'label'`.
   * @default 'label'
   */
  labelElementType?: string;
}

function joinIds(...ids: Array<string | undefined | false>): string | undefined {
  const value = ids.filter(Boolean).join(' ');
  return value || undefined;
}

export function useField(props: AriaFieldProps = {}) {
  const generatedId = useId();
  const fieldId = props.id ?? `preact-a11y-${generatedId}`;
  const labelId = `${fieldId}-label`;
  const descriptionId = `${fieldId}-description`;
  const errorMessageId = `${fieldId}-error`;
  const hasVisibleLabel = props.label != null;
  const ariaLabelledby = props['aria-labelledby'];
  const isLabelElement = (props.labelElementType ?? 'label') === 'label';

  return {
    fieldProps: {
      id: fieldId,
      'aria-label': props['aria-label'],
      'aria-labelledby': hasVisibleLabel
        ? ariaLabelledby
          ? `${labelId} ${ariaLabelledby}`
          : labelId
        : ariaLabelledby,
      'aria-describedby': joinIds(
        props['aria-describedby'],
        props.description != null && descriptionId,
        props.isInvalid && props.errorMessage != null && errorMessageId,
      ),
      'aria-details': props['aria-details'],
      'aria-invalid': props.isInvalid || undefined,
      'aria-required': props.isRequired || undefined,
    },
    labelProps: {
      id: labelId,
      htmlFor: isLabelElement ? fieldId : undefined,
    } satisfies JSX.LabelHTMLAttributes<HTMLLabelElement>,
    descriptionProps: {
      id: descriptionId,
    } satisfies JSX.HTMLAttributes<HTMLElement>,
    errorMessageProps: {
      id: errorMessageId,
    } satisfies JSX.HTMLAttributes<HTMLElement>,
  };
}
