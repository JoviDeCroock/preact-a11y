/*
 * Portions adapted from React Aria (`useSlider`) and React Stately (`useSliderState`,
 * `snapValueToStep`), Copyright 2020 Adobe, licensed under the Apache License 2.0.
 * Modified for Preact by preact-a11y contributors.
 */
import type { JSX, RefObject, TargetedPointerEvent } from '../preactTypes';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useLocale } from '../i18n/I18nProvider';
import { useNumberFormatter } from '../i18n/formatters';
import { useField, type AriaFieldProps } from '../forms/useField';
import { clamp, roundToStepPrecision, snapValueToStep } from '../forms/numberParser';

export type SliderOrientation = 'horizontal' | 'vertical';

export interface AriaSliderProps extends AriaFieldProps {
  value?: number | readonly number[];
  defaultValue?: number | readonly number[];
  /** @default 0 */
  minValue?: number;
  /** @default 100 */
  maxValue?: number;
  /** @default 1 */
  step?: number;
  /** @default 'horizontal' */
  orientation?: SliderOrientation;
  isDisabled?: boolean;
  formatOptions?: Intl.NumberFormatOptions;
  /** Called whenever a thumb value changes, including during a drag. */
  onChange?: (value: number | number[]) => void;
  /** Called when the user stops dragging, presses the track, or finishes a keyboard step. */
  onChangeEnd?: (value: number | number[]) => void;
}

export interface SliderState {
  /** Current value of each thumb. */
  values: number[];
  /** Values restored on form reset. */
  defaultValues: number[];
  minValue: number;
  maxValue: number;
  step: number;
  /** The amount PageUp/PageDown change a thumb by. */
  pageSize: number;
  orientation: SliderOrientation;
  isDisabled: boolean;
  isInvalid: boolean;
  isRequired: boolean;
  /** Labelling and description ids that every thumb inherits from the slider group. */
  groupAria: { labelledBy: string; describedBy?: string; details?: string };
  /** The index of the focused thumb, if any. */
  focusedThumb: number | undefined;
  getThumbValue(index: number): number;
  /** Lowest value a thumb may take (the previous thumb's value, or `minValue`). */
  getThumbMin(index: number): number;
  /** Highest value a thumb may take (the next thumb's value, or `maxValue`). */
  getThumbMax(index: number): number;
  getThumbMinValue(index: number): number;
  getThumbMaxValue(index: number): number;
  /** Thumb position as a percentage between 0 and 100. */
  getThumbPercent(index: number): number;
  /** A value's position as a fraction between 0 and 1. */
  getValuePercent(value: number): number;
  /** Converts a fraction between 0 and 1 to a step-aligned value. */
  getPercentValue(percent: number): number;
  getThumbValueLabel(index: number): string;
  getFormattedValue(value?: number | number[]): string;
  /** The id of a thumb's input element. */
  getThumbId(index: number): string;
  /**
   * Sets a thumb value, snapped to the step and clamped between neighbouring thumbs. Pass
   * `isEnd` to also fire `onChangeEnd`.
   */
  setThumbValue(index: number, value: number, isEnd?: boolean): void;
  setThumbPercent(index: number, percent: number): void;
  incrementThumb(index: number, stepSize?: number): void;
  decrementThumb(index: number, stepSize?: number): void;
  isThumbDragging(index: number): boolean;
  /** Starts or stops a drag. `onChangeEnd` fires when the last drag ends. */
  setThumbDragging(index: number, isDragging: boolean): void;
  setFocusedThumb(index: number | undefined): void;
  isThumbEditable(index: number): boolean;
  setThumbEditable(index: number, isEditable: boolean): void;
  /** Restores a thumb's default value without clamping against the other thumbs. */
  resetThumbValue(index: number): void;
}

export { clamp, roundToStepPrecision, snapValueToStep };

function toValues(value: number | readonly number[] | undefined): number[] | undefined {
  if (value == null) return undefined;
  return typeof value === 'number' ? [value] : [...value];
}

function restrictValues(values: number[], minValue: number, maxValue: number, step: number) {
  return values.map((value, index) => {
    const min = index === 0 ? minValue : values[index - 1]!;
    const max = index === values.length - 1 ? maxValue : values[index + 1]!;
    return snapValueToStep(value, min, max, step);
  });
}

function replaceIndex<T>(array: T[], index: number, value: T): T[] {
  if (array[index] === value) return array;
  const next = [...array];
  next[index] = value;
  return next;
}

function isPrimaryPress(event: PointerEvent): boolean {
  if (event.pointerType !== 'mouse' && event.pointerType !== '') return true;
  return event.button === 0 && !event.altKey && !event.ctrlKey && !event.metaKey;
}

export function useSlider(props: AriaSliderProps = {}, trackRef: RefObject<HTMLDivElement>) {
  const minValue = props.minValue ?? 0;
  const maxValue = props.maxValue ?? 100;
  const step = props.step ?? 1;
  const orientation = props.orientation ?? 'horizontal';
  const isDisabled = props.isDisabled ?? false;
  const isVertical = orientation === 'vertical';
  const isRange = Array.isArray(props.value ?? props.defaultValue);
  const { direction } = useLocale();
  const formatter = useNumberFormatter(props.formatOptions);

  const pageSize = useMemo(() => {
    const size = (maxValue - minValue) / 10;
    return Math.max(snapValueToStep(size, 0, size + step, step), step);
  }, [maxValue, minValue, step]);

  const [initialDefaults] = useState(() =>
    restrictValues(toValues(props.defaultValue) ?? [minValue], minValue, maxValue, step),
  );
  const [uncontrolled, setUncontrolled] = useState(initialDefaults);
  const controlled = toValues(props.value);
  const values = controlled ? restrictValues(controlled, minValue, maxValue, step) : uncontrolled;
  const defaultValues =
    props.defaultValue !== undefined
      ? restrictValues(toValues(props.defaultValue)!, minValue, maxValue, step)
      : initialDefaults;

  // Refs mirror state so several events dispatched before a re-render see the latest values.
  const valuesRef = useRef(values);
  const draggingRef = useRef<boolean[]>([]);
  if (!draggingRef.current.some(Boolean)) valuesRef.current = values;
  const editableRef = useRef<boolean[]>([]);
  const [draggings, setDraggings] = useState<boolean[]>([]);
  const [focusedThumb, setFocusedThumb] = useState<number | undefined>(undefined);

  const { fieldProps, labelProps, descriptionProps, errorMessageProps } = useField({
    ...props,
    labelElementType: 'span',
  });
  const groupId = fieldProps.id;
  const getThumbId = (index: number) => `${groupId}-thumb-${index}`;

  function publicValue(next: number[]): number | number[] {
    return isRange ? next : next[0]!;
  }

  function getThumbMin(index: number) {
    return index === 0 ? minValue : valuesRef.current[index - 1]!;
  }

  function getThumbMax(index: number) {
    const current = valuesRef.current;
    return index === current.length - 1 ? maxValue : current[index + 1]!;
  }

  function isThumbEditable(index: number) {
    return !isDisabled && editableRef.current[index] !== false;
  }

  function commitValues(next: number[]) {
    valuesRef.current = next;
    if (props.value === undefined) setUncontrolled(next);
    props.onChange?.(publicValue(next));
  }

  function updateValue(index: number, value: number) {
    if (!isThumbEditable(index) || Number.isNaN(value)) return;
    const next = snapValueToStep(value, getThumbMin(index), getThumbMax(index), step);
    if (valuesRef.current[index] === next) return;
    commitValues(replaceIndex(valuesRef.current, index, next));
  }

  function setThumbDragging(index: number, dragging: boolean) {
    if (!isThumbEditable(index)) return;
    const wasDragging = draggingRef.current[index] ?? false;
    draggingRef.current = replaceIndex(draggingRef.current, index, dragging);
    setDraggings(draggingRef.current);
    if (wasDragging && !draggingRef.current.some(Boolean)) {
      props.onChangeEnd?.(publicValue(valuesRef.current));
    }
  }

  function getValuePercent(value: number) {
    return (value - minValue) / (maxValue - minValue || 1);
  }

  function getPercentValue(percent: number) {
    const value = percent * (maxValue - minValue) + minValue;
    return clamp(Math.round((value - minValue) / step) * step + minValue, minValue, maxValue);
  }

  function getFormattedValue(value: number | number[] = values): string {
    const list = typeof value === 'number' ? [value] : value;
    if (list.length === 0) return '';
    if (list.length === 1) return formatter.format(list[0]!);
    const rangeFormatter = formatter as Intl.NumberFormat & {
      formatRange?: (start: number, end: number) => string;
    };
    if (list.length === 2 && typeof rangeFormatter.formatRange === 'function') {
      try {
        return rangeFormatter.formatRange(list[0]!, list[1]!);
      } catch {
        // Fall through to the list format for engines that reject the range.
      }
    }
    const formatted = list.map((item) => formatter.format(item));
    try {
      return new Intl.ListFormat(formatter.resolvedOptions().locale, { type: 'unit' }).format(
        formatted,
      );
    } catch {
      return formatted.join(', ');
    }
  }

  const state: SliderState = {
    values,
    defaultValues,
    minValue,
    maxValue,
    step,
    pageSize,
    orientation,
    isDisabled,
    isInvalid: props.isInvalid ?? false,
    isRequired: props.isRequired ?? false,
    groupAria: {
      labelledBy: fieldProps['aria-labelledby'] ?? groupId,
      describedBy: fieldProps['aria-describedby'],
      details: fieldProps['aria-details'],
    },
    focusedThumb,
    getThumbValue: (index) => values[index]!,
    getThumbMin,
    getThumbMax,
    getThumbMinValue: getThumbMin,
    getThumbMaxValue: getThumbMax,
    getThumbPercent: (index) => getValuePercent(values[index]!) * 100,
    getValuePercent,
    getPercentValue,
    getThumbValueLabel: (index) => getFormattedValue(values[index]!),
    getFormattedValue,
    getThumbId,
    setThumbValue(index, value, isEnd = false) {
      if (!isEnd) {
        updateValue(index, value);
        return;
      }
      if (!isThumbEditable(index)) return;
      const wasDragging = draggingRef.current[index] ?? false;
      if (!wasDragging) setThumbDragging(index, true);
      updateValue(index, value);
      if (!wasDragging) setThumbDragging(index, false);
    },
    setThumbPercent(index, percent) {
      updateValue(index, getPercentValue(percent));
    },
    incrementThumb(index, stepSize = 1) {
      const size = Math.max(stepSize, step);
      updateValue(
        index,
        snapValueToStep(valuesRef.current[index]! + size, minValue, maxValue, step),
      );
    },
    decrementThumb(index, stepSize = 1) {
      const size = Math.max(stepSize, step);
      updateValue(
        index,
        snapValueToStep(valuesRef.current[index]! - size, minValue, maxValue, step),
      );
    },
    isThumbDragging: (index) => draggings[index] ?? false,
    setThumbDragging,
    setFocusedThumb,
    isThumbEditable,
    setThumbEditable(index, isEditable) {
      editableRef.current[index] = isEditable;
    },
    resetThumbValue(index) {
      const value = defaultValues[index];
      if (value === undefined || valuesRef.current[index] === value) return;
      commitValues(replaceIndex(valuesRef.current, index, value));
    },
  };

  // Track presses move the closest editable thumb and keep dragging it until the pointer is up.
  const trackDrag = useRef<{ index: number; pointerId: number } | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => () => cleanupRef.current?.(), []);

  function percentFromPointer(clientX: number, clientY: number): number | undefined {
    const track = trackRef.current;
    if (!track) return undefined;
    const rect = track.getBoundingClientRect();
    const size = isVertical ? rect.height : rect.width;
    if (!size) return undefined;
    const offset = isVertical ? clientY - rect.top : clientX - rect.left;
    let percent = offset / size;
    if (direction === 'rtl' || isVertical) percent = 1 - percent;
    return clamp(percent, 0, 1);
  }

  function closestThumb(value: number): number {
    const current = valuesRef.current;
    const split = current.findIndex((item) => value - item < 0);
    if (split === 0) return 0;
    if (split === -1) return current.length - 1;
    const lastLeft = current[split - 1]!;
    const firstRight = current[split]!;
    return Math.abs(lastLeft - value) < Math.abs(firstRight - value) ? split - 1 : split;
  }

  function onTrackPointerDown(event: TargetedPointerEvent<HTMLElement>) {
    if (isDisabled || !isPrimaryPress(event) || draggingRef.current.some(Boolean)) return;
    const percent = percentFromPointer(event.clientX, event.clientY);
    if (percent === undefined) return;
    const value = getPercentValue(percent);
    const index = closestThumb(value);
    if (!isThumbEditable(index)) return;
    event.preventDefault();
    trackDrag.current = { index, pointerId: event.pointerId };
    setFocusedThumb(index);
    document.getElementById(getThumbId(index))?.focus({ preventScroll: true });
    setThumbDragging(index, true);
    updateValue(index, value);

    const move = (moveEvent: PointerEvent) => {
      const drag = trackDrag.current;
      if (!drag || moveEvent.pointerId !== drag.pointerId) return;
      const nextPercent = percentFromPointer(moveEvent.clientX, moveEvent.clientY);
      if (nextPercent !== undefined) latest.current.setThumbPercent(drag.index, nextPercent);
    };
    const end = (endEvent: PointerEvent) => {
      const drag = trackDrag.current;
      if (!drag || endEvent.pointerId !== drag.pointerId) return;
      trackDrag.current = null;
      cleanup();
      latest.current.setThumbDragging(drag.index, false);
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      cleanupRef.current = null;
    };
    cleanupRef.current?.();
    cleanupRef.current = cleanup;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }

  const groupFieldProps: Partial<typeof fieldProps> = { ...fieldProps };
  delete groupFieldProps['aria-invalid'];
  delete groupFieldProps['aria-required'];
  const formattedValues = values.map((value) => formatter.format(value));

  return {
    state,
    groupProps: {
      ...groupFieldProps,
      role: 'group' as const,
      'aria-disabled': isDisabled || undefined,
    } satisfies JSX.HTMLAttributes<HTMLDivElement>,
    trackProps: {
      'data-orientation': orientation,
      onPointerDown: onTrackPointerDown,
      style: { position: 'relative', touchAction: 'none' },
      ref: trackRef,
    } as JSX.HTMLAttributes<HTMLDivElement> & {
      'data-orientation': SliderOrientation;
      ref: RefObject<HTMLDivElement>;
    },
    labelProps: {
      id: labelProps.id,
      // A <label htmlFor> on a group is ignored by WebKit; focus the first thumb instead.
      onClick() {
        if (!isDisabled) document.getElementById(getThumbId(0))?.focus();
      },
    } satisfies JSX.HTMLAttributes<HTMLElement>,
    outputProps: {
      htmlFor: values.map((_, index) => getThumbId(index)).join(' '),
      'aria-live': 'off',
    } satisfies JSX.OutputHTMLAttributes<HTMLOutputElement>,
    descriptionProps,
    errorMessageProps,
    formattedValues,
    valueText: getFormattedValue(values),
  };
}
