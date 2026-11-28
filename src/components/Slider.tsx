import type { ComponentChildren, Ref } from 'preact';
import type { RefObject } from '../preactTypes';
import { useRef } from 'preact/hooks';
import { resolveErrorMessage, VALID_VALIDITY_STATE } from '../forms/useFormValidation';
import { useSlider, type AriaSliderProps, type SliderState } from '../slider/useSlider';
import { useSliderThumb } from '../slider/useSliderThumb';

export interface SliderProps extends AriaSliderProps {
  /** The form field name. Pass an array to name each thumb of a range slider separately. */
  name?: string | readonly string[];
  /** The id of a `<form>` the thumb inputs belong to. */
  form?: string;
  /**
   * Complete accessible names for each thumb. By default a single thumb is labelled by the slider
   * label, and range thumbs are named "Minimum"/"Maximum" followed by the slider label.
   */
  thumbLabels?: string[];
  className?: string;
  trackClassName?: string;
  thumbClassName?: string;
  inputClassName?: string;
  labelClassName?: string;
  outputClassName?: string;
  elementRef?: Ref<HTMLDivElement>;
  renderThumb?: (index: number) => ComponentChildren;
}

interface SliderThumbProps {
  index: number;
  label?: string;
  isFullLabel: boolean;
  name?: string;
  form?: string;
  className?: string;
  inputClassName?: string;
  state: SliderState;
  trackRef: RefObject<HTMLDivElement>;
  formatOptions?: Intl.NumberFormatOptions;
  renderThumb?: (index: number) => ComponentChildren;
}

function SliderThumb({
  index,
  label,
  isFullLabel,
  name,
  form,
  className,
  inputClassName,
  state,
  trackRef,
  formatOptions,
  renderThumb,
}: SliderThumbProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { thumbProps, inputProps } = useSliderThumb(
    {
      index,
      'aria-label': label,
      name,
      form,
      formatOptions,
      trackRef,
    },
    state,
    inputRef,
  );
  // A complete thumb name replaces the slider label instead of being combined with it.
  const ownInputProps = isFullLabel ? { ...inputProps, 'aria-labelledby': undefined } : inputProps;
  return (
    <span {...thumbProps} className={className} data-slider-thumb>
      <input {...ownInputProps} className={inputClassName} />
      {renderThumb?.(index)}
    </span>
  );
}

export function Slider({
  name,
  form,
  thumbLabels,
  className,
  trackClassName,
  thumbClassName,
  inputClassName,
  labelClassName,
  outputClassName,
  elementRef,
  renderThumb,
  label,
  description,
  errorMessage,
  isInvalid,
  ...props
}: SliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const result = useSlider({ label, description, errorMessage, isInvalid, ...props }, trackRef);
  const { state } = result;
  const count = state.values.length;
  const isRange = count > 1;

  function thumbLabel(index: number): string | undefined {
    if (thumbLabels?.[index]) return thumbLabels[index];
    if (!isRange) return undefined;
    if (index === 0) return 'Minimum';
    if (index === count - 1) return 'Maximum';
    return `Value ${index + 1}`;
  }

  function thumbName(index: number): string | undefined {
    if (typeof name === 'string' || name === undefined) return name;
    return name[index];
  }

  const errorContent = resolveErrorMessage(errorMessage, {
    isInvalid: !!isInvalid,
    validationErrors: [],
    validationDetails: VALID_VALIDITY_STATE,
  });

  return (
    <div
      {...result.groupProps}
      className={className}
      data-disabled={state.isDisabled || undefined}
      data-invalid={isInvalid || undefined}
      data-orientation={state.orientation}
      ref={elementRef}
    >
      {label != null && (
        <label {...result.labelProps} className={labelClassName}>
          {label}
        </label>
      )}
      <output {...result.outputProps} className={outputClassName}>
        {result.valueText}
      </output>
      <div {...result.trackProps} className={trackClassName} data-slider-track>
        {state.values.map((_, index) => (
          <SliderThumb
            className={thumbClassName}
            form={form}
            formatOptions={props.formatOptions}
            index={index}
            inputClassName={inputClassName}
            isFullLabel={!!thumbLabels?.[index]}
            key={index}
            label={thumbLabel(index)}
            name={thumbName(index)}
            renderThumb={renderThumb}
            state={state}
            trackRef={trackRef}
          />
        ))}
      </div>
      {description != null && <div {...result.descriptionProps}>{description}</div>}
      {isInvalid && errorContent != null && <div {...result.errorMessageProps}>{errorContent}</div>}
    </div>
  );
}
