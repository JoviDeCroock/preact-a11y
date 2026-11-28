/*
 * Portions adapted from React Aria (`useSliderThumb`), Copyright 2020 Adobe, licensed under the
 * Apache License 2.0. Modified for Preact by preact-a11y contributors.
 */
import type {
  JSX,
  RefObject,
  TargetedEvent,
  TargetedFocusEvent,
  TargetedKeyboardEvent,
  TargetedPointerEvent,
} from '../preactTypes';
import { useEffect, useRef } from 'preact/hooks';
import { useLocale } from '../i18n/I18nProvider';
import { useNumberFormatter } from '../i18n/formatters';
import { useFormReset } from '../forms/useFormReset';
import { clamp, type SliderOrientation, type SliderState } from './useSlider';

export interface AriaSliderThumbProps {
  /** The index of the thumb within the slider. @default 0 */
  index?: number;
  /**
   * An accessible label for the thumb. It is combined with the slider's label, e.g. "Minimum" +
   * "Price". Equivalent to `aria-label`.
   */
  label?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-details'?: string;
  'aria-errormessage'?: string;
  id?: string;
  name?: string;
  form?: string;
  isDisabled?: boolean;
  isRequired?: boolean;
  isInvalid?: boolean;
  /** @default the slider orientation */
  orientation?: SliderOrientation;
  autoFocus?: boolean;
  /** The slider track, used to measure drags. Defaults to the thumb's parent element. */
  trackRef?: RefObject<Element | null>;
  /** Formats `aria-valuetext`; defaults to the slider's `formatOptions`. */
  formatOptions?: Intl.NumberFormatOptions;
  onFocus?: (event: TargetedFocusEvent<HTMLInputElement>) => void;
  onBlur?: (event: TargetedFocusEvent<HTMLInputElement>) => void;
  onFocusChange?: (isFocused: boolean) => void;
}

function isPrimaryPress(event: PointerEvent): boolean {
  if (event.pointerType !== 'mouse' && event.pointerType !== '') return true;
  return event.button === 0 && !event.altKey && !event.ctrlKey && !event.metaKey;
}

export function useSliderThumb(
  props: AriaSliderThumbProps,
  state: SliderState,
  inputRef?: RefObject<HTMLInputElement>,
) {
  const index = props.index ?? 0;
  const { direction } = useLocale();
  const customFormatter = useNumberFormatter(props.formatOptions);
  const inputId = props.id ?? state.getThumbId(index);
  const labelId = `${inputId}-label`;
  const value = state.values[index]!;
  const min = state.getThumbMin(index);
  const max = state.getThumbMax(index);
  const isDisabled = state.isDisabled || (props.isDisabled ?? false);
  const orientation = props.orientation ?? state.orientation;
  const isVertical = orientation === 'vertical';
  const reverseX = direction === 'rtl';
  const isDragging = state.isThumbDragging(index);
  const isFocused = state.focusedThumb === index;
  const isInvalid = props.isInvalid ?? state.isInvalid;
  const isRequired = props.isRequired ?? state.isRequired;
  const ariaLabel = props['aria-label'] ?? props.label;

  state.setThumbEditable(index, !isDisabled);

  const latest = useRef(state);
  latest.current = state;
  const drag = useRef<{ pointerId: number; position: number; last: number } | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanupRef.current?.(), []);

  useFormReset(inputRef, state.defaultValues[index], () => latest.current.resetThumbValue(index));

  function focusInput() {
    const input = inputRef?.current ?? document.getElementById(inputId);
    input?.focus({ preventScroll: true });
  }

  function keyboardUpdate(update: () => void) {
    state.setThumbDragging(index, true);
    update();
    state.setThumbDragging(index, false);
  }

  function onKeyDown(event: TargetedKeyboardEvent<HTMLInputElement>) {
    if (isDisabled) return;
    const pageStep = event.shiftKey ? state.pageSize : state.step;
    let update: (() => void) | undefined;
    switch (event.key) {
      case 'PageUp':
        update = () => state.incrementThumb(index, state.pageSize);
        break;
      case 'PageDown':
        update = () => state.decrementThumb(index, state.pageSize);
        break;
      case 'Home':
        update = () => state.setThumbValue(index, state.getThumbMinValue(index));
        break;
      case 'End':
        update = () => state.setThumbValue(index, state.getThumbMaxValue(index));
        break;
      case 'ArrowUp':
        update = () => state.incrementThumb(index, pageStep);
        break;
      case 'ArrowDown':
        update = () => state.decrementThumb(index, pageStep);
        break;
      case 'ArrowRight':
        update = reverseX
          ? () => state.decrementThumb(index, pageStep)
          : () => state.incrementThumb(index, pageStep);
        break;
      case 'ArrowLeft':
        update = reverseX
          ? () => state.incrementThumb(index, pageStep)
          : () => state.decrementThumb(index, pageStep);
        break;
    }
    if (!update || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    keyboardUpdate(update);
  }

  function onThumbPointerDown(event: TargetedPointerEvent<HTMLElement>) {
    if (isDisabled || !isPrimaryPress(event)) return;
    // Keep the native range input from handling the press itself; the thumb drives the value.
    event.preventDefault();
    focusInput();
    state.setFocusedThumb(index);
    const track = props.trackRef?.current ?? event.currentTarget.parentElement;
    drag.current = { pointerId: event.pointerId, position: Number.NaN, last: 0 };
    const axis = (pointer: PointerEvent) => (isVertical ? pointer.clientY : pointer.clientX);
    drag.current.last = axis(event);
    state.setThumbDragging(index, true);

    const move = (moveEvent: PointerEvent) => {
      const current = drag.current;
      if (!current || moveEvent.pointerId !== current.pointerId) return;
      const rect = (track ?? event.currentTarget).getBoundingClientRect();
      const size = isVertical ? rect.height : rect.width;
      if (!size) return;
      const s = latest.current;
      if (Number.isNaN(current.position))
        current.position = s.getValuePercent(s.values[index]!) * size;
      let delta = axis(moveEvent) - current.last;
      current.last = axis(moveEvent);
      if (isVertical || reverseX) delta = -delta;
      current.position += delta;
      s.setThumbPercent(index, clamp(current.position / size, 0, 1));
    };
    const end = (endEvent: PointerEvent) => {
      if (!drag.current || endEvent.pointerId !== drag.current.pointerId) return;
      drag.current = null;
      cleanup();
      focusInput();
      latest.current.setThumbDragging(index, false);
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

  let position = state.getThumbPercent(index);
  if (isVertical || reverseX) position = 100 - position;
  const valueText = props.formatOptions
    ? customFormatter.format(value)
    : state.getThumbValueLabel(index);
  const labelledBy = [
    props['aria-labelledby'] ?? (ariaLabel != null ? inputId : undefined),
    state.groupAria.labelledBy,
  ]
    .filter(Boolean)
    .join(' ');
  const describedBy = [state.groupAria.describedBy, props['aria-describedby']]
    .filter(Boolean)
    .join(' ');
  const details = [state.groupAria.details, props['aria-details']].filter(Boolean).join(' ');

  return {
    thumbProps: {
      'data-disabled': isDisabled || undefined,
      'data-dragging': isDragging || undefined,
      'data-focused': isFocused || undefined,
      'data-orientation': orientation,
      'data-value': value,
      onPointerDown: onThumbPointerDown,
      style: {
        '--slider-thumb-percent': `${state.getThumbPercent(index)}%`,
        position: 'absolute',
        [isVertical ? 'top' : 'left']: `${position}%`,
        transform: 'translate(-50%, -50%)',
        touchAction: 'none',
      },
    } as JSX.HTMLAttributes<HTMLElement> & {
      'data-disabled'?: true;
      'data-orientation': SliderOrientation;
      'data-value': number;
    },
    inputProps: {
      ref: inputRef,
      id: inputId,
      type: 'range' as const,
      tabIndex: isDisabled ? undefined : 0,
      min,
      max,
      step: state.step,
      value,
      name: props.name,
      form: props.form,
      disabled: isDisabled,
      autoFocus: props.autoFocus,
      'aria-label': ariaLabel,
      'aria-labelledby': labelledBy || undefined,
      'aria-describedby': describedBy || undefined,
      'aria-details': details || undefined,
      'aria-orientation': orientation,
      'aria-valuetext': valueText,
      'aria-required': isRequired || undefined,
      'aria-invalid': isInvalid || undefined,
      'aria-errormessage': props['aria-errormessage'],
      onFocus(event: TargetedFocusEvent<HTMLInputElement>) {
        state.setFocusedThumb(index);
        props.onFocus?.(event);
        props.onFocusChange?.(true);
      },
      onBlur(event: TargetedFocusEvent<HTMLInputElement>) {
        state.setFocusedThumb(undefined);
        props.onBlur?.(event);
        props.onFocusChange?.(false);
      },
      onInput(event: TargetedEvent<HTMLInputElement, Event>) {
        state.setThumbValue(index, Number.parseFloat(event.currentTarget.value));
      },
      onChange(event: TargetedEvent<HTMLInputElement, Event>) {
        state.setThumbValue(index, Number.parseFloat(event.currentTarget.value), true);
      },
      onKeyDown,
    } satisfies JSX.InputHTMLAttributes<HTMLInputElement> & {
      ref: RefObject<HTMLInputElement> | undefined;
    },
    labelProps: {
      id: labelId,
      htmlFor: inputId,
    } satisfies JSX.LabelHTMLAttributes<HTMLLabelElement>,
    isDragging,
    isFocused,
    isDisabled,
  };
}
