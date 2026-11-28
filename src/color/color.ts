/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type {
  JSX,
  RefObject,
  TargetedEvent,
  TargetedFocusEvent,
  TargetedKeyboardEvent,
  TargetedPointerEvent,
} from '../preactTypes';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useField, type AriaFieldProps } from '../forms/useField';
import { useLocale } from '../i18n/I18nProvider';
import { useId } from '../utils/useId';
import {
  clampNumber,
  colorSpaceForChannel,
  colorToHexInt,
  colorToString,
  convertColor,
  formatColorChannelValue,
  getColorChannelName,
  getColorChannelRange,
  getColorChannels,
  getColorChannelValue,
  getColorHueName,
  getColorName,
  snapToStep,
  tryParseColor,
  withColorChannelValue,
  type ColorChannel,
  type ColorValue,
} from './colorMath';

export {
  colorToHexInt,
  colorToString,
  convertColor,
  formatColorChannelValue,
  getColorChannelName,
  getColorChannelRange,
  getColorChannels,
  getColorChannelValue,
  getColorHueName,
  getColorName,
  normalizeHue,
  parseColor,
  tryParseColor,
  withColorChannelValue,
  type ColorChannel,
  type ColorChannelRange,
  type ColorFormat,
  type ColorSpace,
  type ColorValue,
} from './colorMath';

type WithoutRef<Props> = Omit<Props, 'ref'>;

/** Consumer-owned state contract shared by all color hooks. */
export interface ColorState {
  value: ColorValue;
  setValue(value: ColorValue): void;
}

const COLOR_PICKER = 'Color picker';

// Matches React Aria's hidden-but-operable range inputs: they cover the control so touch screen
// readers can find them, but never intercept pointer events.
const hiddenInputStyle: JSX.CSSProperties = {
  border: 0,
  clipPath: 'inset(50%)',
  height: '100%',
  margin: '0',
  opacity: 0.0001,
  overflow: 'hidden',
  padding: 0,
  pointerEvents: 'none',
  position: 'absolute',
  whiteSpace: 'nowrap',
  width: '100%',
};

function setChannel(state: ColorState, channel: ColorChannel, value: number) {
  if (Number.isNaN(value)) return;
  state.setValue(withColorChannelValue(state.value, channel, value));
}

/** Sets several channels at once in a single color space, avoiding lossy round trips. */
function withChannels(color: ColorValue, values: Array<[ColorChannel, number]>): ColorValue {
  const space = colorSpaceForChannel(color, values.find(([channel]) => channel !== 'alpha')![0]);
  let next = convertColor(color, space);
  for (const [channel, value] of values) next = withColorChannelValue(next, channel, value);
  return convertColor(next, color.space);
}

function isPrimaryPointer(event: PointerEvent) {
  return !(
    event.pointerType === 'mouse' &&
    (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey)
  );
}

function channelPercent(color: ColorValue, channel: ColorChannel) {
  const range = getColorChannelRange(channel);
  return (
    ((getColorChannelValue(color, channel) - range.minValue) / (range.maxValue - range.minValue)) *
    100
  );
}

/** Serializes a color as a CSS Color 4 string (`rgb(r g b / a)` or `hsl(h s% l% / a)`). */
export function colorToCSS(color: ColorValue) {
  const alpha = color.alpha ?? 1;
  if (color.space === 'hsl') {
    return `hsl(${color.channels.hue ?? 0} ${color.channels.saturation ?? 0}% ${color.channels.lightness ?? 0}% / ${alpha})`;
  }
  const { channels } = convertColor(color, 'rgb');
  return `rgb(${[channels.red ?? 0, channels.green ?? 0, channels.blue ?? 0].map(Math.round).join(' ')} / ${alpha})`;
}

function useActivePointer() {
  return useRef<number | null>(null);
}

export interface AriaColorAreaProps {
  xChannel: ColorChannel;
  yChannel: ColorChannel;
  isDisabled?: boolean;
  /** Overrides the accessible name of the horizontal input. */
  xChannelLabel?: string;
  /** Overrides the accessible name of the vertical input. */
  yChannelLabel?: string;
  /** Form field name for the x channel input. */
  xName?: string;
  /** Form field name for the y channel input. */
  yName?: string;
  form?: string;
  /** Optional refs to the two inputs. Defaults to the first two inputs inside the area. */
  inputXRef?: RefObject<HTMLInputElement>;
  inputYRef?: RefObject<HTMLInputElement>;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
}

export interface ColorAreaAria {
  colorAreaProps: WithoutRef<JSX.HTMLAttributes<HTMLDivElement>>;
  thumbProps: WithoutRef<JSX.HTMLAttributes<HTMLDivElement>>;
  xInputProps: WithoutRef<JSX.InputHTMLAttributes<HTMLInputElement>>;
  yInputProps: WithoutRef<JSX.InputHTMLAttributes<HTMLInputElement>>;
  isDragging: boolean;
}

/**
 * A two-dimensional color picker. Pointer input maps to both channels; the visually hidden range
 * inputs expose a single "2D slider" tab stop where Left/Right adjust the x channel and Up/Down
 * the y channel (Shift, PageUp/PageDown, and Home/End move by a page).
 */
export function useColorArea(
  props: AriaColorAreaProps,
  state: ColorState,
  ref: RefObject<HTMLElement>,
): ColorAreaAria {
  const { xChannel, yChannel, isDisabled } = props;
  const { direction, locale } = useLocale();
  const rtl = direction === 'rtl';
  const [isDragging, setDragging] = useState(false);
  const [focusedInput, setFocusedInput] = useState<'x' | 'y' | null>(null);
  const [changedViaKeyboard, setChangedViaKeyboard] = useState(false);
  const activePointer = useActivePointer();
  const xRange = getColorChannelRange(xChannel);
  const yRange = getColorChannelRange(yChannel);
  const color = state.value;
  const xValue = getColorChannelValue(color, xChannel);
  const yValue = getColorChannelValue(color, yChannel);
  const space = colorSpaceForChannel(color, xChannel);
  const zChannel =
    getColorChannels(space).find((channel) => channel !== xChannel && channel !== yChannel) ??
    xChannel;

  function input(axis: 'x' | 'y') {
    const explicit = axis === 'x' ? props.inputXRef : props.inputYRef;
    return (
      explicit?.current ??
      ref.current?.querySelectorAll<HTMLInputElement>('input')[axis === 'x' ? 0 : 1] ??
      null
    );
  }

  function focusInput(axis: 'x' | 'y') {
    input(axis)?.focus({ preventScroll: true });
  }

  function setX(value: number) {
    state.setValue(withColorChannelValue(color, xChannel, snapToStep(value, xRange)));
  }

  function setY(value: number) {
    state.setValue(withColorChannelValue(color, yChannel, snapToStep(value, yRange)));
  }

  function update(event: PointerEvent) {
    if (isDisabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    let x = clampNumber((event.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const y = clampNumber((event.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
    if (rtl) x = 1 - x;
    state.setValue(
      withChannels(color, [
        [xChannel, snapToStep(xRange.minValue + x * (xRange.maxValue - xRange.minValue), xRange)],
        [
          yChannel,
          snapToStep(yRange.minValue + (1 - y) * (yRange.maxValue - yRange.minValue), yRange),
        ],
      ]),
    );
  }

  function onKeyDown(event: TargetedKeyboardEvent<HTMLInputElement>) {
    if (isDisabled) return;
    const xStep = event.shiftKey ? xRange.pageSize : xRange.step;
    const yStep = event.shiftKey ? yRange.pageSize : yRange.step;
    const flip = rtl ? -1 : 1;
    let axis: 'x' | 'y';
    switch (event.key) {
      case 'ArrowLeft':
        setX(xValue - xStep * flip);
        axis = 'x';
        break;
      case 'ArrowRight':
        setX(xValue + xStep * flip);
        axis = 'x';
        break;
      case 'Home':
        setX(xValue - xRange.pageSize * flip);
        axis = 'x';
        break;
      case 'End':
        setX(xValue + xRange.pageSize * flip);
        axis = 'x';
        break;
      case 'ArrowUp':
        setY(yValue + yStep);
        axis = 'y';
        break;
      case 'ArrowDown':
        setY(yValue - yStep);
        axis = 'y';
        break;
      case 'PageUp':
        setY(yValue + yRange.pageSize);
        axis = 'y';
        break;
      case 'PageDown':
        setY(yValue - yRange.pageSize);
        axis = 'y';
        break;
      default:
        return;
    }
    event.preventDefault();
    setChangedViaKeyboard(true);
    setFocusedInput(axis);
    focusInput(axis);
  }

  function onBlur(event: TargetedFocusEvent<HTMLInputElement>) {
    const next = event.relatedTarget as Node | null;
    if (!next || !ref.current?.contains(next)) setChangedViaKeyboard(false);
  }

  function describe(channel: ColorChannel) {
    const named = (value: ColorChannel) =>
      `${getColorChannelName(value)}: ${formatColorChannelValue(color, value, locale)}`;
    const other = channel === yChannel ? xChannel : yChannel;
    const parts = changedViaKeyboard ? [named(channel)] : [named(channel), named(other)];
    if (!changedViaKeyboard && zChannel !== xChannel) parts.push(named(zChannel));
    return `${parts.join(', ')}, ${getColorName(color, locale)}`;
  }

  const groupLabel = props['aria-label'];
  const inputLabel = props['aria-labelledby']
    ? undefined
    : groupLabel
      ? `${groupLabel}, ${COLOR_PICKER}`
      : COLOR_PICKER;

  function inputProps(axis: 'x' | 'y'): WithoutRef<JSX.InputHTMLAttributes<HTMLInputElement>> {
    const channel = axis === 'x' ? xChannel : yChannel;
    const range = axis === 'x' ? xRange : yRange;
    const isFocusedAxis = axis === 'x' ? focusedInput !== 'y' : focusedInput === 'y';
    return {
      type: 'range' as const,
      min: range.minValue,
      max: range.maxValue,
      step: range.step,
      value: axis === 'x' ? xValue : yValue,
      name: axis === 'x' ? props.xName : props.yName,
      form: props.form,
      disabled: isDisabled,
      tabIndex: isFocusedAxis ? undefined : -1,
      'aria-hidden': isFocusedAxis || changedViaKeyboard ? undefined : true,
      'aria-label': (axis === 'x' ? props.xChannelLabel : props.yChannelLabel) ?? inputLabel,
      'aria-labelledby': props['aria-labelledby'],
      'aria-describedby': props['aria-describedby'],
      'aria-roledescription': '2D slider',
      'aria-orientation': axis === 'x' ? 'horizontal' : 'vertical',
      'aria-valuetext': describe(channel),
      style: hiddenInputStyle,
      onFocus: () => setFocusedInput(axis),
      onBlur,
      onKeyDown,
      onInput(event: TargetedEvent<HTMLInputElement, Event>) {
        setChannel(state, channel, event.currentTarget.valueAsNumber);
      },
    };
  }

  function endDrag(event: TargetedPointerEvent<HTMLDivElement>) {
    if (activePointer.current !== event.pointerId) return;
    activePointer.current = null;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDragging(false);
    focusInput(focusedInput ?? 'x');
  }

  const xPercent = channelPercent(color, xChannel);
  const yPercent = channelPercent(color, yChannel);

  return {
    colorAreaProps: {
      role: 'group' as const,
      'aria-label': groupLabel ? `${groupLabel}, ${COLOR_PICKER}` : undefined,
      'aria-labelledby': props['aria-labelledby'],
      'aria-disabled': isDisabled || undefined,
      style: { position: 'relative', touchAction: 'none' },
      onPointerDown(event) {
        if (isDisabled || activePointer.current != null || !isPrimaryPointer(event)) return;
        // Keep focus on the hidden input instead of letting the browser blur it.
        event.preventDefault();
        event.currentTarget.setPointerCapture?.(event.pointerId);
        activePointer.current = event.pointerId;
        setChangedViaKeyboard(false);
        setDragging(true);
        update(event);
        focusInput('x');
      },
      onPointerMove(event) {
        if (activePointer.current === event.pointerId) update(event);
      },
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
    },
    thumbProps: {
      role: 'presentation' as const,
      style: {
        left: `${rtl ? 100 - xPercent : xPercent}%`,
        top: `${100 - yPercent}%`,
      },
    },
    xInputProps: inputProps('x'),
    yInputProps: inputProps('y'),
    isDragging,
  };
}

export interface AriaColorSliderProps {
  channel: ColorChannel;
  orientation?: 'horizontal' | 'vertical';
  isDisabled?: boolean;
  /** The accessible name of the input. Defaults to the channel name, e.g. `Hue`. */
  label?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  name?: string;
  form?: string;
}

export interface ColorSliderAria {
  labelProps: WithoutRef<JSX.LabelHTMLAttributes<HTMLLabelElement>>;
  trackProps: WithoutRef<JSX.HTMLAttributes<HTMLDivElement>>;
  thumbProps: WithoutRef<JSX.HTMLAttributes<HTMLDivElement>>;
  inputProps: WithoutRef<JSX.InputHTMLAttributes<HTMLInputElement>>;
  outputProps: WithoutRef<JSX.OutputHTMLAttributes<HTMLOutputElement>>;
  isDragging: boolean;
}

/** Adjusts a single color channel, converting between color spaces when needed. */
export function useColorSlider(
  props: AriaColorSliderProps,
  state: ColorState,
  trackRef: RefObject<HTMLElement>,
): ColorSliderAria {
  const { channel, isDisabled } = props;
  const { direction, locale } = useLocale();
  const id = useId();
  const labelId = `${id}-label`;
  const inputId = `${id}-input`;
  const [isDragging, setDragging] = useState(false);
  const activePointer = useActivePointer();
  const orientation = props.orientation ?? 'horizontal';
  const flipX = orientation === 'horizontal' && direction === 'rtl';
  const range = getColorChannelRange(channel);
  const color = state.value;
  const value = getColorChannelValue(color, channel);

  function set(next: number) {
    state.setValue(withColorChannelValue(color, channel, snapToStep(next, range)));
  }

  function focusInput() {
    trackRef.current?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
  }

  function update(event: PointerEvent) {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || isDisabled) return;
    let ratio =
      orientation === 'horizontal'
        ? (event.clientX - rect.left) / Math.max(1, rect.width)
        : 1 - (event.clientY - rect.top) / Math.max(1, rect.height);
    ratio = clampNumber(ratio, 0, 1);
    if (flipX) ratio = 1 - ratio;
    set(range.minValue + ratio * (range.maxValue - range.minValue));
  }

  function endDrag(event: TargetedPointerEvent<HTMLDivElement>) {
    if (activePointer.current !== event.pointerId) return;
    activePointer.current = null;
    setDragging(false);
  }

  let valueText = formatColorChannelValue(color, channel, locale);
  if (channel === 'hue') valueText += `, ${getColorHueName(color)}`;
  else if (channel !== 'alpha') valueText += `, ${getColorName(color, locale)}`;

  const percent = channelPercent(color, channel);

  return {
    labelProps: { id: labelId, htmlFor: inputId },
    trackProps: {
      role: 'presentation' as const,
      style: { position: 'relative', touchAction: 'none' },
      onPointerDown(event) {
        if (isDisabled || !isPrimaryPointer(event)) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture?.(event.pointerId);
        activePointer.current = event.pointerId;
        setDragging(true);
        update(event);
        focusInput();
      },
      onPointerMove(event) {
        if (activePointer.current === event.pointerId) update(event);
      },
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
    },
    thumbProps: {
      role: 'presentation' as const,
      style: {
        [orientation === 'horizontal' ? 'left' : 'bottom']: `${flipX ? 100 - percent : percent}%`,
      },
    },
    inputProps: {
      id: inputId,
      type: 'range' as const,
      min: range.minValue,
      max: range.maxValue,
      step: range.step,
      value,
      name: props.name,
      form: props.form,
      disabled: isDisabled,
      'aria-label':
        props.label ??
        props['aria-label'] ??
        (props['aria-labelledby'] ? undefined : getColorChannelName(channel)),
      'aria-labelledby': props['aria-labelledby'],
      'aria-orientation': orientation,
      'aria-valuetext': valueText,
      style: hiddenInputStyle,
      onInput(event: TargetedEvent<HTMLInputElement, Event>) {
        setChannel(state, channel, event.currentTarget.valueAsNumber);
      },
      onKeyDown(event: TargetedKeyboardEvent<HTMLInputElement>) {
        if (isDisabled) return;
        const step = event.shiftKey ? range.pageSize : range.step;
        const flip = flipX ? -1 : 1;
        if (event.key === 'ArrowRight') set(value + step * flip);
        else if (event.key === 'ArrowLeft') set(value - step * flip);
        else if (event.key === 'ArrowUp') set(value + step);
        else if (event.key === 'ArrowDown') set(value - step);
        else if (event.key === 'PageUp') set(value + range.pageSize);
        else if (event.key === 'PageDown') set(value - range.pageSize);
        else if (event.key === 'Home') set(range.minValue);
        else if (event.key === 'End') set(range.maxValue);
        else return;
        event.preventDefault();
      },
    },
    outputProps: {
      htmlFor: inputId,
      'aria-live': 'off',
    },
    isDragging,
  };
}

export interface AriaColorWheelProps {
  isDisabled?: boolean;
  /** The accessible name of the input. Defaults to `Hue`. */
  label?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  name?: string;
  form?: string;
  /**
   * Outer and inner radius of the ring in pixels. When provided, pointer presses outside the ring
   * are ignored and the thumb is positioned with `left`/`top` instead of a rotation.
   */
  outerRadius?: number;
  innerRadius?: number;
}

export interface ColorWheelAria {
  trackProps: WithoutRef<JSX.HTMLAttributes<HTMLDivElement>>;
  thumbProps: WithoutRef<JSX.HTMLAttributes<HTMLDivElement>>;
  inputProps: WithoutRef<JSX.InputHTMLAttributes<HTMLInputElement>>;
  isDragging: boolean;
}

/**
 * Adjusts the hue channel around a circle. Hue 0 sits at the top and increases clockwise, which
 * matches a plain CSS `conic-gradient` of hues.
 */
export function useColorWheel(
  props: AriaColorWheelProps,
  state: ColorState,
  ref: RefObject<HTMLElement>,
): ColorWheelAria {
  const { isDisabled, outerRadius, innerRadius = 0 } = props;
  const [isDragging, setDragging] = useState(false);
  const activePointer = useActivePointer();
  const color = state.value;
  const hue = getColorChannelValue(color, 'hue');
  const range = getColorChannelRange('hue');

  function setHue(value: number) {
    const wrapped = (((Math.round(value / range.step) * range.step) % 360) + 360) % 360;
    setChannel(state, 'hue', wrapped);
  }

  function pointFor(event: PointerEvent) {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return null;
    const x = event.clientX - (rect.left + rect.width / 2);
    const y = event.clientY - (rect.top + rect.height / 2);
    return { x, y, radius: Math.sqrt(x * x + y * y) };
  }

  function update(event: PointerEvent) {
    const point = pointFor(event);
    if (!point || isDisabled) return;
    setHue(((Math.atan2(point.y, point.x) * 180) / Math.PI + 450) % 360);
  }

  function endDrag(event: TargetedPointerEvent<HTMLDivElement>) {
    if (activePointer.current !== event.pointerId) return;
    activePointer.current = null;
    setDragging(false);
  }

  let thumbStyle: JSX.CSSProperties = { transform: `rotate(${hue}deg)` };
  let trackStyle: JSX.CSSProperties = { touchAction: 'none' };
  if (outerRadius != null) {
    const thumbRadius = (innerRadius + outerRadius) / 2;
    const angle = ((hue - 90) * Math.PI) / 180;
    thumbStyle = {
      position: 'absolute',
      left: `${(outerRadius + thumbRadius * Math.cos(angle)).toFixed(3)}px`,
      top: `${(outerRadius + thumbRadius * Math.sin(angle)).toFixed(3)}px`,
      transform: 'translate(-50%, -50%)',
    };
    trackStyle = {
      ...trackStyle,
      position: 'relative',
      width: `${outerRadius * 2}px`,
      height: `${outerRadius * 2}px`,
    };
  }

  return {
    trackProps: {
      role: 'presentation' as const,
      style: trackStyle,
      onPointerDown(event) {
        if (isDisabled || !isPrimaryPointer(event)) return;
        const point = pointFor(event);
        if (
          outerRadius != null &&
          point &&
          (point.radius < innerRadius || point.radius > outerRadius)
        ) {
          return;
        }
        event.preventDefault();
        event.currentTarget.setPointerCapture?.(event.pointerId);
        activePointer.current = event.pointerId;
        setDragging(true);
        update(event);
        ref.current?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
      },
      onPointerMove(event) {
        if (activePointer.current === event.pointerId) update(event);
      },
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
    },
    thumbProps: {
      role: 'presentation' as const,
      style: thumbStyle,
    },
    inputProps: {
      type: 'range' as const,
      min: range.minValue,
      max: range.maxValue,
      step: range.step,
      value: hue,
      name: props.name,
      form: props.form,
      disabled: isDisabled,
      'aria-label':
        props.label ?? props['aria-label'] ?? (props['aria-labelledby'] ? undefined : 'Hue'),
      'aria-labelledby': props['aria-labelledby'],
      'aria-valuetext': `${formatColorChannelValue(color, 'hue')}, ${getColorHueName(color)}`,
      style: hiddenInputStyle,
      onInput(event: TargetedEvent<HTMLInputElement, Event>) {
        setChannel(state, 'hue', event.currentTarget.valueAsNumber);
      },
      onKeyDown(event: TargetedKeyboardEvent<HTMLInputElement>) {
        if (isDisabled) return;
        const step = event.shiftKey ? range.pageSize : range.step;
        if (event.key === 'ArrowRight' || event.key === 'ArrowUp') setHue(hue + step);
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') setHue(hue - step);
        else if (event.key === 'PageUp') setHue(hue + range.pageSize);
        else if (event.key === 'PageDown') setHue(hue - range.pageSize);
        else return;
        event.preventDefault();
      },
    },
    isDragging,
  };
}

export interface AriaColorChannelFieldProps extends AriaFieldProps {
  channel: ColorChannel;
  isDisabled?: boolean;
  isReadOnly?: boolean;
  name?: string;
  form?: string;
}

export interface ColorFieldAria {
  labelProps: WithoutRef<JSX.LabelHTMLAttributes<HTMLLabelElement>>;
  inputProps: WithoutRef<JSX.InputHTMLAttributes<HTMLInputElement>>;
  descriptionProps: WithoutRef<JSX.HTMLAttributes<HTMLElement>>;
  errorMessageProps: WithoutRef<JSX.HTMLAttributes<HTMLElement>>;
  isInvalid: boolean;
}

/** A numeric spin button for one channel of a color. */
export function useColorChannelField(
  props: AriaColorChannelFieldProps,
  state: ColorState,
  _ref?: RefObject<HTMLInputElement>,
): ColorFieldAria {
  const field = useField({
    ...props,
    'aria-label':
      props['aria-label'] ??
      (props.label != null || props['aria-labelledby']
        ? undefined
        : getColorChannelName(props.channel)),
  });
  const range = getColorChannelRange(props.channel);
  const value = getColorChannelValue(state.value, props.channel);
  const blocked = props.isDisabled || props.isReadOnly;

  function set(next: number) {
    state.setValue(withColorChannelValue(state.value, props.channel, snapToStep(next, range)));
  }

  return {
    labelProps: field.labelProps,
    descriptionProps: field.descriptionProps,
    errorMessageProps: field.errorMessageProps,
    inputProps: {
      ...field.fieldProps,
      role: 'spinbutton' as const,
      type: 'number' as const,
      inputMode: 'decimal',
      min: range.minValue,
      max: range.maxValue,
      step: range.step,
      value,
      name: props.name,
      form: props.form,
      disabled: props.isDisabled,
      readOnly: props.isReadOnly,
      'aria-valuenow': value,
      'aria-valuemin': range.minValue,
      'aria-valuemax': range.maxValue,
      'aria-valuetext': formatColorChannelValue(state.value, props.channel),
      onInput(event: TargetedEvent<HTMLInputElement, Event>) {
        if (blocked) return;
        // Clearing the input yields NaN; keep the last valid channel value instead.
        const next = event.currentTarget.valueAsNumber;
        if (!Number.isNaN(next)) setChannel(state, props.channel, next);
      },
      onBlur(event: TargetedFocusEvent<HTMLInputElement>) {
        // Restore the committed value when the input was left empty or out of range.
        event.currentTarget.value = String(getColorChannelValue(state.value, props.channel));
      },
      onKeyDown(event: TargetedKeyboardEvent<HTMLInputElement>) {
        if (blocked) return;
        if (event.key === 'ArrowUp') set(value + range.step);
        else if (event.key === 'ArrowDown') set(value - range.step);
        else if (event.key === 'PageUp') set(value + range.pageSize);
        else if (event.key === 'PageDown') set(value - range.pageSize);
        else if (event.key === 'Home') set(range.minValue);
        else if (event.key === 'End') set(range.maxValue);
        else return;
        event.preventDefault();
      },
    },
    isInvalid: props.isInvalid || false,
  };
}

function hexFor(color: ColorValue) {
  return colorToString(color, (color.alpha ?? 1) < 1 ? 'hexa' : 'hex');
}

export interface AriaColorFieldProps extends AriaFieldProps {
  isDisabled?: boolean;
  isReadOnly?: boolean;
  placeholder?: string;
  name?: string;
  form?: string;
}

/**
 * A text field that accepts hex (with or without `#`), `rgb()`, `hsl()`, and `hsb()` colors.
 * The value commits on blur or Enter; ArrowUp/ArrowDown step the hex value by one.
 */
export function useColorField(
  props: AriaColorFieldProps,
  state: ColorState,
  _ref?: RefObject<HTMLInputElement>,
): ColorFieldAria {
  const [inputValue, setInputValue] = useState(() => hexFor(state.value));
  const [isInvalid, setInvalid] = useState(false);
  const field = useField({ ...props, isInvalid: props.isInvalid || isInvalid });
  useEffect(() => setInputValue(hexFor(state.value)), [state.value]);
  const blocked = props.isReadOnly || props.isDisabled;

  function commit() {
    if (blocked) return;
    if (!inputValue.trim()) {
      setInvalid(false);
      setInputValue(hexFor(state.value));
      return;
    }
    const parsed = tryParseColor(inputValue);
    setInvalid(!parsed);
    if (!parsed) return;
    // Keep the consumer's color space when the typed value is equivalent.
    const next = convertColor(parsed, state.value.space);
    state.setValue(next);
    setInputValue(hexFor(next));
  }

  function step(amount: number) {
    const current = tryParseColor(inputValue) ?? state.value;
    const int = clampNumber(colorToHexInt(current) + amount, 0, 0xffffff);
    const next = tryParseColor(`#${int.toString(16).padStart(6, '0')}`)!;
    const converted = convertColor({ ...next, alpha: current.alpha ?? 1 }, state.value.space);
    setInvalid(false);
    state.setValue(converted);
    setInputValue(hexFor(converted));
  }

  return {
    labelProps: field.labelProps,
    descriptionProps: field.descriptionProps,
    errorMessageProps: field.errorMessageProps,
    inputProps: {
      ...field.fieldProps,
      type: 'text' as const,
      value: inputValue,
      name: props.name,
      form: props.form,
      placeholder: props.placeholder ?? '#000000',
      disabled: props.isDisabled,
      readOnly: props.isReadOnly,
      autoComplete: 'off',
      autoCorrect: 'off',
      spellcheck: false,
      onInput(event: TargetedEvent<HTMLInputElement, Event>) {
        setInputValue(event.currentTarget.value);
      },
      onBlur: commit,
      onKeyDown(event: TargetedKeyboardEvent<HTMLInputElement>) {
        if (blocked) return;
        if (event.key === 'Enter') commit();
        else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          event.preventDefault();
          step(event.key === 'ArrowUp' ? 1 : -1);
        }
      },
    },
    isInvalid: props.isInvalid || isInvalid,
  };
}

export interface AriaColorSwatchProps {
  /** The color to display, as a parsed value or any string accepted by `parseColor`. */
  color?: ColorValue | string;
  /** Overrides the generated color description, e.g. a brand color name. */
  colorName?: string;
  id?: string;
  /** Appended to the color name, e.g. `Background` gives `vibrant red, Background`. */
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

export interface ColorSwatchAria {
  colorSwatchProps: WithoutRef<JSX.HTMLAttributes<HTMLDivElement>>;
  color: ColorValue;
}

const TRANSPARENT: ColorValue = {
  space: 'rgb',
  channels: { red: 255, green: 255, blue: 255 },
  alpha: 0,
};

/** An image of a color, named by its perceptual description (or `colorName`). */
export function useColorSwatch(props: AriaColorSwatchProps): ColorSwatchAria {
  const { locale } = useLocale();
  const id = useId(props.id);
  const color =
    typeof props.color === 'string'
      ? (tryParseColor(props.color) ?? TRANSPARENT)
      : (props.color ?? TRANSPARENT);
  const colorName =
    props.colorName ?? ((color.alpha ?? 1) === 0 ? 'transparent' : getColorName(color, locale));
  return {
    colorSwatchProps: {
      id,
      role: 'img' as const,
      'aria-roledescription': 'color swatch',
      'aria-label': [colorName, props['aria-label']].filter(Boolean).join(', '),
      'aria-labelledby': props['aria-labelledby'] ? `${id} ${props['aria-labelledby']}` : undefined,
      style: { backgroundColor: colorToCSS(color), forcedColorAdjust: 'none' },
    },
    color,
  };
}
