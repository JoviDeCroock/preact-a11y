import type { ComponentChildren, Ref } from 'preact';
import { useRef, useState } from 'preact/hooks';
import {
  colorToString,
  parseColor,
  useColorArea,
  useColorField,
  useColorSlider,
  useColorSwatch,
  useColorWheel,
  type AriaColorAreaProps,
  type AriaColorFieldProps,
  type AriaColorSliderProps,
  type AriaColorSwatchProps,
  type AriaColorWheelProps,
  type ColorState,
  type ColorValue,
} from '../color/color';
import { mergeRefs } from '../utils/mergeRefs';

type ColorInput = ColorValue | string;

interface ColorValueProps {
  value?: ColorInput;
  defaultValue?: ColorInput;
  onChange?: (value: ColorValue) => void;
}

const normalize = (value: ColorInput) => (typeof value === 'string' ? parseColor(value) : value);

function useColorState(
  { value, defaultValue, onChange }: ColorValueProps,
  fallback: string,
): ColorState {
  const [internal, setInternal] = useState(() => normalize(defaultValue ?? fallback));
  const current = value != null ? normalize(value) : internal;
  return {
    value: current,
    setValue(next) {
      if (value == null) setInternal(next);
      onChange?.(next);
    },
  };
}

export interface ColorSwatchProps extends AriaColorSwatchProps {
  className?: string;
  elementRef?: Ref<HTMLDivElement>;
}

/** An image of a color, named by its perceptual description. */
export function ColorSwatch({ className, elementRef, ...props }: ColorSwatchProps) {
  const { colorSwatchProps, color } = useColorSwatch(props);
  return (
    <div
      {...colorSwatchProps}
      className={className}
      data-color={colorToString(color, 'hexa')}
      ref={elementRef}
    />
  );
}

export interface ColorSliderProps extends Omit<AriaColorSliderProps, 'label'>, ColorValueProps {
  /** Visible label. Defaults to the channel name when omitted. */
  label?: string;
  className?: string;
  trackClassName?: string;
  thumbClassName?: string;
  showValue?: boolean;
}

/** A slider that adjusts one channel of a color. */
export function ColorSlider({
  className,
  trackClassName,
  thumbClassName,
  showValue = true,
  value,
  defaultValue,
  onChange,
  ...props
}: ColorSliderProps) {
  const state = useColorState({ value, defaultValue, onChange }, 'hsl(0, 100%, 50%)');
  const trackRef = useRef<HTMLDivElement>(null);
  const slider = useColorSlider(props, state, trackRef);
  return (
    <div
      className={className}
      data-channel={props.channel}
      data-disabled={props.isDisabled || undefined}
      data-dragging={slider.isDragging || undefined}
      data-orientation={props.orientation ?? 'horizontal'}
    >
      {props.label != null && <label {...slider.labelProps}>{props.label}</label>}
      {showValue && (
        <output {...slider.outputProps}>{slider.inputProps['aria-valuetext']?.toString()}</output>
      )}
      <div {...slider.trackProps} className={trackClassName} data-color-track ref={trackRef}>
        <div {...slider.thumbProps} className={thumbClassName} data-color-thumb>
          <input {...slider.inputProps} />
        </div>
      </div>
    </div>
  );
}

export interface ColorAreaProps
  extends Omit<AriaColorAreaProps, 'xChannel' | 'yChannel'>, ColorValueProps {
  /** Defaults to the color space's first non-hue channel (e.g. saturation). */
  xChannel?: AriaColorAreaProps['xChannel'];
  /** Defaults to the color space's second non-hue channel (e.g. brightness). */
  yChannel?: AriaColorAreaProps['yChannel'];
  className?: string;
  thumbClassName?: string;
  elementRef?: Ref<HTMLDivElement>;
}

const AREA_AXES = {
  rgb: ['red', 'green'],
  hsl: ['saturation', 'lightness'],
  hsv: ['saturation', 'brightness'],
} as const;

/** A two-dimensional color picker over two channels. */
export function ColorArea({
  className,
  thumbClassName,
  elementRef,
  value,
  defaultValue,
  onChange,
  xChannel,
  yChannel,
  ...props
}: ColorAreaProps) {
  const state = useColorState({ value, defaultValue, onChange }, 'hsb(0, 100%, 100%)');
  const ref = useRef<HTMLDivElement>(null);
  const [defaultX, defaultY] = AREA_AXES[state.value.space];
  const area = useColorArea(
    { ...props, xChannel: xChannel ?? defaultX, yChannel: yChannel ?? defaultY },
    state,
    ref,
  );
  return (
    <div
      {...area.colorAreaProps}
      className={className}
      data-disabled={props.isDisabled || undefined}
      data-dragging={area.isDragging || undefined}
      ref={mergeRefs(ref, elementRef)}
    >
      <div {...area.thumbProps} className={thumbClassName} data-color-thumb>
        <input {...area.xInputProps} />
        <input {...area.yInputProps} />
      </div>
    </div>
  );
}

export interface ColorWheelProps extends AriaColorWheelProps, ColorValueProps {
  className?: string;
  thumbClassName?: string;
  children?: ComponentChildren;
}

/** A circular hue picker. */
export function ColorWheel({
  className,
  thumbClassName,
  value,
  defaultValue,
  onChange,
  children,
  ...props
}: ColorWheelProps) {
  const state = useColorState({ value, defaultValue, onChange }, 'hsl(0, 100%, 50%)');
  const ref = useRef<HTMLDivElement>(null);
  const wheel = useColorWheel(props, state, ref);
  return (
    <div
      {...wheel.trackProps}
      className={className}
      data-disabled={props.isDisabled || undefined}
      data-dragging={wheel.isDragging || undefined}
      ref={ref}
    >
      <div {...wheel.thumbProps} className={thumbClassName} data-color-thumb />
      <input {...wheel.inputProps} />
      {children}
    </div>
  );
}

export interface ColorFieldProps extends AriaColorFieldProps, ColorValueProps {
  className?: string;
  inputClassName?: string;
}

/** A text field for entering a color as hex, `rgb()`, `hsl()`, or `hsb()`. */
export function ColorField({
  className,
  inputClassName,
  value,
  defaultValue,
  onChange,
  ...props
}: ColorFieldProps) {
  const state = useColorState({ value, defaultValue, onChange }, '#000000');
  const field = useColorField(props, state);
  return (
    <div
      className={className}
      data-disabled={props.isDisabled || undefined}
      data-invalid={field.isInvalid || undefined}
      data-readonly={props.isReadOnly || undefined}
    >
      {props.label != null && <label {...field.labelProps}>{props.label}</label>}
      <input {...field.inputProps} className={inputClassName} />
      {props.description != null && <div {...field.descriptionProps}>{props.description}</div>}
      {field.isInvalid && props.errorMessage != null && (
        <div {...field.errorMessageProps}>{props.errorMessage}</div>
      )}
    </div>
  );
}
