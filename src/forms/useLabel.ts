import type { ComponentChildren } from 'preact';
import type { JSX } from '../preactTypes';
import { useId } from 'preact/hooks';

export interface AriaLabelProps {
  /** The id of the labelled element. When provided, a `<label>` also receives `htmlFor`. */
  id?: string;
  label?: ComponentChildren;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  /**
   * The element type used to render the label. `htmlFor` is only added for `'label'`.
   * @default 'label'
   */
  labelElementType?: string;
}

export function useLabel(props: AriaLabelProps = {}) {
  const generatedId = useId();
  const labelId = `preact-a11y-label-${generatedId}`;
  const hasLabel = props.label != null;
  const ariaLabelledby = props['aria-labelledby'];
  return {
    labelProps: {
      id: labelId,
      htmlFor:
        props.id != null && (props.labelElementType ?? 'label') === 'label' ? props.id : undefined,
    } satisfies JSX.LabelHTMLAttributes<HTMLLabelElement>,
    fieldProps: {
      ...(props.id != null ? { id: props.id } : {}),
      'aria-label': props['aria-label'],
      'aria-labelledby': hasLabel
        ? ariaLabelledby
          ? `${labelId} ${ariaLabelledby}`
          : labelId
        : ariaLabelledby,
    },
  };
}
