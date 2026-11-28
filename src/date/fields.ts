/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { ComponentChildren } from 'preact';
import type {
  JSX,
  RefObject,
  TargetedEvent,
  TargetedFocusEvent,
  TargetedKeyboardEvent,
  TargetedPointerEvent,
} from '../preactTypes';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { useField, type AriaFieldProps } from '../forms/useField';
import { useLocale } from '../i18n/I18nProvider';
import { useId } from '../utils/useId';
import type { AriaCalendarProps, CalendarDate } from './calendar';
import type { DayOfWeek } from './dateUtils';

type WithoutRef<Props> = Omit<Props, 'ref'>;

export type DateSegmentType =
  | 'day'
  | 'month'
  | 'year'
  | 'era'
  | 'hour'
  | 'minute'
  | 'second'
  | 'dayPeriod'
  | 'timeZoneName'
  | 'literal';

export interface DateSegment {
  type: DateSegmentType;
  text: string;
  value?: number;
  minValue?: number;
  maxValue?: number;
  isPlaceholder?: boolean;
  /** Placeholder text shown while the segment is empty, e.g. `mm`. */
  placeholder?: string;
  isEditable?: boolean;
}

/** Consumer-owned state contract shared by date and time field hooks. */
export interface DateFieldState {
  segments: readonly DateSegment[];
  isInvalid?: boolean;
  /**
   * Sets a segment value. For `dayPeriod`, 0 is AM and 1 is PM. For typed digits this receives
   * the accumulated number (e.g. `1` then `12`).
   */
  setSegment(type: DateSegmentType, value: number): void;
  increment?(type: DateSegmentType, amount?: number): void;
  decrement?(type: DateSegmentType, amount?: number): void;
  clearSegment?(type: DateSegmentType): void;
  /** The committed value, serialized into the hidden form input (e.g. `2026-08-15`). */
  value?: { toString(): string } | string | null;
  /** The value restored when the parent form is reset. */
  defaultValue?: { toString(): string } | string | null;
  /** Called with `defaultValue` when the parent form is reset. */
  setValue?(value: { toString(): string } | string | null | undefined): void;
  isDisabled?: boolean;
  isReadOnly?: boolean;
  isRequired?: boolean;
}

/** Private prop used by the picker hooks to render the inner field as `presentation`. */
const PICKER_FIELD = '__preactA11yPickerField';

export interface AriaDateFieldProps extends AriaFieldProps {
  isDisabled?: boolean;
  isReadOnly?: boolean;
  autoFocus?: boolean;
  /** Name of the hidden input used for HTML form submission. */
  name?: string;
  form?: string;
  /** `native` renders a required hidden text input so empty fields block form submission. */
  validationBehavior?: 'aria' | 'native';
  /** A ref to the hidden input, used to restore `defaultValue` when the form resets. */
  inputRef?: RefObject<HTMLInputElement>;
  onFocus?: (event: FocusEvent) => void;
  onBlur?: (event: FocusEvent) => void;
  onFocusChange?: (isFocused: boolean) => void;
  [PICKER_FIELD]?: boolean;
}

export interface DateFieldAria {
  labelProps: WithoutRef<JSX.HTMLAttributes<HTMLElement>>;
  descriptionProps: WithoutRef<JSX.HTMLAttributes<HTMLElement>>;
  errorMessageProps: WithoutRef<JSX.HTMLAttributes<HTMLElement>>;
  fieldProps: WithoutRef<JSX.HTMLAttributes<HTMLDivElement>>;
  /** Props for a hidden `<input>` carrying the value for HTML forms. */
  inputProps: WithoutRef<JSX.InputHTMLAttributes<HTMLInputElement>>;
  isInvalid: boolean;
}

interface FieldData {
  ariaLabel?: string;
  ariaLabelledBy?: string;
  ariaDescribedBy?: string;
  isDisabled: boolean;
  isReadOnly: boolean;
  isInvalid: boolean;
  isRequired: boolean;
  fieldRef: RefObject<HTMLElement>;
}

// Data passed from useDateField to the segments rendered from the same state object.
const fieldData = new WeakMap<DateFieldState, FieldData>();

const SEGMENT_SELECTOR = '[data-segment]';

function focusableSegments(root: ParentNode | null | undefined) {
  return [...(root?.querySelectorAll<HTMLElement>(SEGMENT_SELECTOR) ?? [])].filter(
    (element) => element.tabIndex >= 0 && !element.hasAttribute('aria-hidden'),
  );
}

function focusFirst(root: HTMLElement | null | undefined) {
  focusableSegments(root)[0]?.focus();
}

/**
 * Focuses the segment before the clicked element (or the last segment), skipping back over a
 * trailing run of placeholders, like React Aria's `useDatePickerGroup`.
 */
function focusLast(root: HTMLElement, target: EventTarget | null) {
  const segments = focusableSegments(root);
  if (!segments.length) return;
  let index = segments.length - 1;
  if (target instanceof Node && target !== root) {
    const following = segments.findIndex(
      (segment) => segment.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_PRECEDING,
    );
    if (following > 0) index = following - 1;
  }
  while (index > 0 && segments[index]!.hasAttribute('data-placeholder')) {
    if (!segments[index - 1]!.hasAttribute('data-placeholder')) break;
    index--;
  }
  segments[index]!.focus();
}

function joinIds(...ids: Array<string | false | null | undefined>) {
  return ids.filter(Boolean).join(' ') || undefined;
}

/**
 * Groups date segments into a labeled field and connects the hidden form input. Segments read
 * the field's label, description, and disabled/read-only state from this hook.
 */
export function useDateField(
  props: AriaDateFieldProps,
  state: DateFieldState,
  ref: RefObject<HTMLElement>,
): DateFieldAria {
  const isInvalid = Boolean(props.isInvalid ?? state.isInvalid);
  const field = useField({ ...props, isInvalid });
  const isDisabled = Boolean(props.isDisabled || state.isDisabled);
  const isReadOnly = Boolean(props.isReadOnly || state.isReadOnly);
  const isRequired = Boolean(props.isRequired || state.isRequired);
  const inPicker = Boolean(props[PICKER_FIELD]);
  const labelId = props.label != null ? field.labelProps.id : undefined;
  const ariaLabelledBy = joinIds(labelId, props['aria-labelledby']);
  const describedBy = field.fieldProps['aria-describedby'];

  fieldData.set(state, {
    ariaLabel: props['aria-label'],
    ariaLabelledBy,
    ariaDescribedBy: describedBy,
    isDisabled,
    isReadOnly,
    isInvalid,
    isRequired,
    fieldRef: ref,
  });

  const autoFocus = useRef(props.autoFocus);
  useEffect(() => {
    if (autoFocus.current) focusFirst(ref.current);
    autoFocus.current = false;
  }, [ref]);

  // Restore the default value when the parent form resets.
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    const form = props.inputRef?.current?.form;
    if (!form) return;
    const onReset = () => latest.current.setValue?.(latest.current.defaultValue);
    form.addEventListener('reset', onReset);
    return () => form.removeEventListener('reset', onReset);
  }, [props.inputRef]);

  const isFocusWithin = useRef(false);
  const focusHandlers = {
    onFocusIn(event: TargetedFocusEvent<HTMLDivElement>) {
      if (isFocusWithin.current) return;
      isFocusWithin.current = true;
      props.onFocus?.(event);
      props.onFocusChange?.(true);
    },
    onFocusOut(event: TargetedFocusEvent<HTMLDivElement>) {
      const next = event.relatedTarget as Node | null;
      if (next && event.currentTarget.contains(next)) return;
      isFocusWithin.current = false;
      props.onBlur?.(event);
      props.onFocusChange?.(false);
    },
  };

  const groupProps: WithoutRef<JSX.HTMLAttributes<HTMLDivElement>> = inPicker
    ? { role: 'presentation' as const, ...focusHandlers }
    : {
        id: field.fieldProps.id,
        role: 'group' as const,
        'aria-label': props['aria-label'],
        'aria-labelledby': ariaLabelledBy,
        'aria-describedby': describedBy,
        'aria-disabled': isDisabled || undefined,
        'aria-readonly': isReadOnly || undefined,
        'aria-invalid': isInvalid || undefined,
        'aria-required': isRequired || undefined,
        ...focusHandlers,
      };

  const value = state.value == null ? '' : String(state.value);
  const native = props.validationBehavior === 'native';

  return {
    labelProps: {
      id: field.labelProps.id,
      onClick: () => focusFirst(ref.current),
    },
    descriptionProps: field.descriptionProps,
    errorMessageProps: field.errorMessageProps,
    fieldProps: {
      ...groupProps,
      style: { unicodeBidi: 'isolate' },
      onPointerDown(event: TargetedPointerEvent<HTMLDivElement>) {
        // Presses on the field chrome (not a segment) focus the nearest segment.
        if (isDisabled || event.target !== event.currentTarget) return;
        event.preventDefault();
        focusLast(event.currentTarget, event.target);
      },
    },
    inputProps: {
      type: native ? 'text' : 'hidden',
      hidden: native || undefined,
      name: props.name,
      form: props.form,
      value,
      disabled: isDisabled,
      required: native ? isRequired : undefined,
      // The hidden input is controlled by the segments.
      onChange: () => {},
    },
    isInvalid,
  };
}

/** Same as `useDateField`, for fields whose segments are only hours, minutes, and seconds. */
export function useTimeField(
  props: AriaDateFieldProps,
  state: DateFieldState,
  ref: RefObject<HTMLElement>,
): DateFieldAria {
  return useDateField(props, state, ref);
}

export interface AriaDateSegmentProps {
  isDisabled?: boolean;
  isReadOnly?: boolean;
}

export interface DateSegmentAria {
  segmentProps: WithoutRef<JSX.HTMLAttributes<HTMLElement>>;
  isPlaceholder: boolean;
  isEditable: boolean;
}

const SEGMENT_NAMES: Record<Exclude<DateSegmentType, 'literal'>, string> = {
  era: 'era',
  year: 'year',
  month: 'month',
  day: 'day',
  hour: 'hour',
  minute: 'minute',
  second: 'second',
  dayPeriod: 'AM/PM',
  timeZoneName: 'time zone',
};

// Default PageUp/PageDown step per segment, matching React Stately.
const PAGE_STEP: Partial<Record<DateSegmentType, number>> = {
  year: 5,
  month: 2,
  day: 7,
  hour: 2,
  minute: 15,
  second: 15,
};

function useSegmentName(type: DateSegmentType) {
  const { locale } = useLocale();
  return useMemo(() => {
    if (type === 'literal') return '';
    try {
      const names = new Intl.DisplayNames(locale, { type: 'dateTimeField' });
      return names.of(type) ?? SEGMENT_NAMES[type];
    } catch {
      return SEGMENT_NAMES[type];
    }
  }, [locale, type]);
}

function useDayPeriods() {
  const { locale } = useLocale();
  return useMemo(() => {
    const formatter = new Intl.DateTimeFormat(locale, { hour: 'numeric', hour12: true });
    const marker = (hour: number) =>
      formatter.formatToParts(new Date(2000, 0, 1, hour)).find((part) => part.type === 'dayPeriod')
        ?.value ?? '';
    return [marker(0), marker(12)] as const;
  }, [locale]);
}

function useMonthName(value: number | undefined) {
  const { locale } = useLocale();
  return useMemo(
    () =>
      value == null
        ? ''
        : new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
            new Date(Date.UTC(2000, value - 1, 1)),
          ),
    [locale, value],
  );
}

function startsWith(marker: string, key: string, locale: string) {
  if (!marker || !key) return false;
  const collator = new Intl.Collator(locale, { sensitivity: 'base' });
  return collator.compare(marker.slice(0, key.length), key) === 0;
}

/**
 * A single editable unit of a date or time field: a spin button that accepts typed digits
 * (auto-advancing when complete), Arrow/Page/Home/End stepping, Backspace, and AM/PM letters.
 */
export function useDateSegment(
  segment: DateSegment,
  state: DateFieldState,
  ref: RefObject<HTMLElement>,
  props: AriaDateSegmentProps = {},
): DateSegmentAria {
  const { locale, direction } = useLocale();
  const data = fieldData.get(state);
  const id = useId();
  const enteredKeys = useRef('');
  const name = useSegmentName(segment.type);
  const [am, pm] = useDayPeriods();
  const monthName = useMonthName(segment.type === 'month' ? segment.value : undefined);
  const isLiteral = segment.type === 'literal';
  const segmentEditable = segment.isEditable !== false;
  const disabled = Boolean(props.isDisabled ?? data?.isDisabled ?? state.isDisabled);
  const readOnly = Boolean(
    props.isReadOnly || data?.isReadOnly || state.isReadOnly || !segmentEditable,
  );
  const isNumeric = segment.type !== 'dayPeriod' && segment.type !== 'era';
  const isEditable = !disabled && !readOnly;

  function root() {
    return (
      data?.fieldRef.current ??
      ref.current?.closest<HTMLElement>('[role="group"], [role="presentation"]') ??
      ref.current?.parentElement ??
      null
    );
  }

  function focusSibling(offset: 1 | -1) {
    const segments = focusableSegments(root());
    const index = segments.indexOf(ref.current!);
    const next = segments[index + offset];
    next?.focus();
    return next;
  }

  // If the focused segment unmounts (e.g. granularity changes), keep focus inside the field.
  useLayoutEffect(() => {
    const element = ref.current;
    const container = root();
    return () => {
      if (element && document.activeElement === element) {
        // Focus the previous segment, or the next one when it was the first.
        const segments = focusableSegments(container);
        const index = segments.indexOf(element);
        const others = segments.filter((other) => other !== element);
        (others[index - 1] ?? others[index] ?? others.at(-1))?.focus();
      }
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- capture the mount-time elements
  }, [ref]);

  function adjust(step: 1 | -1, amount = 1) {
    enteredKeys.current = '';
    if (!isEditable) return;
    const action = step > 0 ? state.increment : state.decrement;
    if (action) {
      action(segment.type, amount);
      return;
    }
    const min = segment.minValue ?? 0;
    const max = segment.maxValue ?? (segment.type === 'dayPeriod' ? 1 : Number.MAX_SAFE_INTEGER);
    // An empty segment starts from its bound in the direction of travel.
    if (segment.value == null) {
      state.setSegment(segment.type, step > 0 ? min : max);
      return;
    }
    const range = max - min + 1;
    state.setSegment(
      segment.type,
      min + ((((segment.value - min + step * amount) % range) + range) % range),
    );
  }

  function backspace() {
    if (segment.isPlaceholder) {
      enteredKeys.current = '';
      focusSibling(-1);
      return;
    }
    if (!isEditable) return;
    if (isNumeric && /^\d+$/.test(segment.text)) {
      const next = segment.text.slice(0, -1);
      const parsed = Number(next);
      if (!next || parsed === 0) state.clearSegment?.(segment.type);
      else state.setSegment(segment.type, parsed);
      enteredKeys.current = parsed === 0 ? '' : next;
    } else {
      state.clearSegment?.(segment.type);
    }
  }

  function input(key: string) {
    if (!isEditable) return;
    if (segment.type === 'dayPeriod') {
      if (startsWith(am, key, locale)) state.setSegment('dayPeriod', 0);
      else if (startsWith(pm, key, locale)) state.setSegment('dayPeriod', 1);
      else return;
      focusSibling(1);
      return;
    }
    if (!isNumeric || !/^\d$/.test(key)) return;
    const typed = enteredKeys.current + key;
    const number = Number(typed);
    const max = segment.maxValue;
    // When the accumulated number overflows, start over from the typed digit.
    state.setSegment(segment.type, max != null && number > max ? Number(key) : number);
    if (max != null && (Number(`${number}0`) > max || typed.length >= String(max).length)) {
      enteredKeys.current = '';
      focusSibling(1);
    } else {
      enteredKeys.current = typed;
    }
  }

  function onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    switch (event.key) {
      case 'ArrowUp':
      case 'ArrowDown':
        event.preventDefault();
        adjust(event.key === 'ArrowUp' ? 1 : -1);
        return;
      case 'PageUp':
      case 'PageDown':
        event.preventDefault();
        adjust(event.key === 'PageUp' ? 1 : -1, PAGE_STEP[segment.type] ?? 1);
        return;
      case 'Home':
      case 'End': {
        event.preventDefault();
        enteredKeys.current = '';
        const bound = event.key === 'Home' ? segment.minValue : segment.maxValue;
        if (isEditable && bound != null) state.setSegment(segment.type, bound);
        return;
      }
      case 'Backspace':
      case 'Delete':
        event.preventDefault();
        backspace();
        return;
      case 'ArrowLeft':
      case 'ArrowRight': {
        event.preventDefault();
        const forward = event.key === 'ArrowRight';
        if (direction === 'rtl') focusVisual(forward ? 1 : -1);
        else focusSibling(forward ? 1 : -1);
        return;
      }
      case 'Tab':
      case 'Enter':
      case 'Escape':
        return;
      default:
        if (event.key.length === 1) {
          event.preventDefault();
          input(event.key);
        }
    }
  }

  // In RTL layouts the DOM order of segments may not match their visual order, so move by
  // on-screen position (like React Aria), falling back to DOM order when layout is unknown.
  function focusVisual(visualDirection: 1 | -1) {
    const segments = focusableSegments(root());
    const current = ref.current;
    if (!current) return;
    const fromX = current.getBoundingClientRect().left;
    let closest: HTMLElement | undefined;
    let closestDistance = Infinity;
    for (const element of segments) {
      const distance = element.getBoundingClientRect().left - fromX;
      if (Math.sign(distance) === visualDirection && Math.abs(distance) < closestDistance) {
        closest = element;
        closestDistance = Math.abs(distance);
      }
    }
    if (closest) closest.focus();
    else focusSibling(visualDirection === 1 ? -1 : 1);
  }

  if (isLiteral) {
    return {
      segmentProps: { 'aria-hidden': true } satisfies JSX.HTMLAttributes<HTMLElement>,
      isPlaceholder: false,
      isEditable: false,
    };
  }

  const firstEditable = state.segments.find(
    (value) => value.type !== 'literal' && value.isEditable !== false,
  );
  const isInvalid = Boolean(data?.isInvalid ?? state.isInvalid);
  // Only describe the first segment, unless invalid, to avoid repeating the description.
  const describedBy =
    firstEditable === segment || firstEditable?.type === segment.type || isInvalid
      ? data?.ariaDescribedBy
      : undefined;

  let valueText = segment.isPlaceholder ? '' : segment.text;
  if (segment.type === 'month' && !segment.isPlaceholder && monthName) {
    valueText = monthName !== valueText ? `${valueText} – ${monthName}` : monthName;
  } else if (segment.type === 'hour' && !segment.isPlaceholder) {
    const period = state.segments.find((value) => value.type === 'dayPeriod');
    if (period && !period.isPlaceholder) valueText = `${valueText} ${period.text}`;
  }

  const ariaLabel = data?.ariaLabel;
  const ariaLabelledBy = data?.ariaLabelledBy;
  const style: JSX.CSSProperties = { caretColor: 'transparent' };
  if (direction === 'rtl') {
    style.unicodeBidi = 'embed';
    if (isNumeric) style.direction = 'ltr';
  }
  const isTextbox = segment.type === 'timeZoneName';

  return {
    segmentProps: {
      id,
      role: isTextbox ? ('textbox' as const) : ('spinbutton' as const),
      'data-segment': segment.type,
      'data-placeholder': segment.isPlaceholder || undefined,
      tabIndex: disabled ? undefined : 0,
      contentEditable: isEditable,
      spellcheck: isEditable ? false : undefined,
      autoCorrect: isEditable ? 'off' : undefined,
      enterKeyHint: isEditable ? 'next' : undefined,
      inputMode: !isEditable || !isNumeric ? undefined : 'numeric',
      'aria-label': `${name}${ariaLabel ? `, ${ariaLabel}` : ''}${ariaLabelledBy ? ', ' : ''}`,
      'aria-labelledby': ariaLabelledBy ? `${id} ${ariaLabelledBy}` : undefined,
      'aria-describedby': describedBy,
      'aria-disabled': disabled || undefined,
      'aria-readonly': readOnly || undefined,
      'aria-invalid': isInvalid || undefined,
      'aria-required': data?.isRequired || state.isRequired || undefined,
      'aria-valuemin': isTextbox ? undefined : segment.minValue,
      'aria-valuemax': isTextbox ? undefined : segment.maxValue,
      'aria-valuenow': isTextbox ? undefined : segment.value,
      'aria-valuetext': isTextbox ? undefined : valueText || 'Empty',
      style,
      onKeyDown,
      onFocus() {
        enteredKeys.current = '';
        // Collapse the selection so browsers keep firing input events on the segment.
        const selection = window.getSelection();
        if (ref.current && selection) selection.collapse(ref.current);
      },
      onBeforeInput(event: TargetedEvent<HTMLElement, InputEvent>) {
        // Virtual keyboards report keys through beforeinput rather than keydown.
        event.preventDefault();
        if (event.inputType.startsWith('delete')) backspace();
        else if (event.data) for (const character of event.data) input(character);
      },
      onPointerDown(event: TargetedPointerEvent<HTMLElement>) {
        // Let the browser focus the pressed segment instead of the field's nearest segment.
        event.stopPropagation();
      },
    } satisfies JSX.HTMLAttributes<HTMLElement> & { 'data-segment': string },
    isPlaceholder: segment.isPlaceholder || false,
    isEditable: !isLiteral && segmentEditable,
  };
}

export interface DatePickerState {
  isOpen: boolean;
  open(): void;
  close(): void;
  toggle(): void;
}

export interface AriaDatePickerProps extends AriaFieldProps {
  isDisabled?: boolean;
  isReadOnly?: boolean;
  isOpen?: boolean;
  autoFocus?: boolean;
  name?: string;
  form?: string;
  validationBehavior?: 'aria' | 'native';
  /** Forwarded to the calendar in the popover. */
  minValue?: CalendarDate | null;
  maxValue?: CalendarDate | null;
  firstDayOfWeek?: DayOfWeek | number;
  pageBehavior?: 'visible' | 'single';
  'aria-label'?: string;
}

/** Props to pass to `useDateField` for the field inside a date picker. */
export interface DatePickerFieldProps extends Pick<
  AriaDateFieldProps,
  | 'id'
  | 'aria-label'
  | 'aria-labelledby'
  | 'aria-describedby'
  | 'isDisabled'
  | 'isReadOnly'
  | 'isRequired'
  | 'isInvalid'
  | 'autoFocus'
  | 'name'
  | 'form'
  | 'validationBehavior'
> {
  [PICKER_FIELD]?: boolean;
}

export interface DatePickerAria {
  labelProps: WithoutRef<JSX.HTMLAttributes<HTMLElement>>;
  descriptionProps: WithoutRef<JSX.HTMLAttributes<HTMLElement>>;
  errorMessageProps: WithoutRef<JSX.HTMLAttributes<HTMLElement>>;
  groupProps: WithoutRef<JSX.HTMLAttributes<HTMLDivElement>>;
  /** Pass to `useDateField` (it renders the inner field as `presentation`). */
  fieldProps: DatePickerFieldProps;
  buttonProps: JSX.ButtonHTMLAttributes<HTMLButtonElement>;
  dialogProps: WithoutRef<JSX.HTMLAttributes<HTMLDivElement>>;
  calendarProps: { autoFocus: true } & Pick<
    AriaCalendarProps,
    | 'minValue'
    | 'maxValue'
    | 'isDisabled'
    | 'isReadOnly'
    | 'isInvalid'
    | 'errorMessage'
    | 'firstDayOfWeek'
    | 'pageBehavior'
  >;
}

function usePickerProps(
  props: AriaDatePickerProps,
  state: DatePickerState,
  ref?: RefObject<HTMLElement>,
): DatePickerAria {
  const field = useField(props);
  const dialogId = useId(props.id ? `${props.id}-dialog` : undefined);
  const fieldId = useId();
  const groupId = field.fieldProps.id;
  const buttonId = `${groupId}-button`;
  const labelledBy =
    joinIds(props.label != null && field.labelProps.id, props['aria-labelledby']) ??
    (props['aria-label'] ? groupId : undefined);
  const describedBy = field.fieldProps['aria-describedby'];
  const isBlocked = props.isDisabled || props.isReadOnly;

  return {
    labelProps: {
      id: field.labelProps.id,
      onClick: () => focusFirst(ref?.current),
    },
    descriptionProps: field.descriptionProps,
    errorMessageProps: field.errorMessageProps,
    groupProps: {
      id: groupId,
      role: 'group' as const,
      'aria-label': props['aria-label'],
      'aria-labelledby': joinIds(
        props.label != null && field.labelProps.id,
        props['aria-labelledby'],
      ),
      'aria-describedby': describedBy,
      'aria-disabled': props.isDisabled || undefined,
      'aria-invalid': props.isInvalid || undefined,
      onKeyDown(event: TargetedKeyboardEvent<HTMLDivElement>) {
        if (state.isOpen || isBlocked) return;
        if (event.altKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
          event.preventDefault();
          state.open();
        }
      },
    } satisfies WithoutRef<JSX.HTMLAttributes<HTMLDivElement>>,
    fieldProps: {
      id: fieldId,
      'aria-labelledby': labelledBy,
      'aria-describedby': describedBy,
      isDisabled: props.isDisabled,
      isReadOnly: props.isReadOnly,
      isRequired: props.isRequired,
      isInvalid: props.isInvalid,
      autoFocus: props.autoFocus,
      name: props.name,
      form: props.form,
      validationBehavior: props.validationBehavior,
      [PICKER_FIELD]: true,
    },
    buttonProps: {
      id: buttonId,
      type: 'button',
      disabled: isBlocked,
      'aria-label': 'Calendar',
      'aria-labelledby': joinIds(buttonId, labelledBy),
      'aria-describedby': describedBy,
      'aria-haspopup': 'dialog',
      'aria-expanded': state.isOpen,
      'aria-controls': state.isOpen ? dialogId : undefined,
      onClick: () => state.toggle(),
    } satisfies JSX.ButtonHTMLAttributes<HTMLButtonElement>,
    dialogProps: {
      id: dialogId,
      role: 'dialog' as const,
      'aria-modal': true,
      'aria-labelledby': joinIds(buttonId, labelledBy),
      onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
        if (event.key === 'Escape') {
          event.stopPropagation();
          state.close();
          // Return focus to the field so keyboard users are not stranded.
          queueMicrotask(() => focusLast(ref?.current ?? document.body, null));
        }
      },
    } satisfies WithoutRef<JSX.HTMLAttributes<HTMLDivElement>>,
    calendarProps: {
      autoFocus: true,
      minValue: props.minValue,
      maxValue: props.maxValue,
      isDisabled: props.isDisabled,
      isReadOnly: props.isReadOnly,
      isInvalid: props.isInvalid,
      errorMessage: props.errorMessage,
      firstDayOfWeek: props.firstDayOfWeek,
      pageBehavior: props.pageBehavior,
    },
  };
}

/**
 * Wires a date field, a calendar trigger button, and a calendar dialog together. Pass `ref`
 * (the group element) so label clicks and Escape can move focus to the field.
 */
export function useDatePicker(
  props: AriaDatePickerProps,
  state: DatePickerState,
  ref?: RefObject<HTMLElement>,
) {
  return usePickerProps(props, state, ref);
}

export interface AriaDateRangePickerProps extends AriaDatePickerProps {
  startLabel?: ComponentChildren;
  endLabel?: ComponentChildren;
  /** Form field names for the start and end hidden inputs. */
  startName?: string;
  endName?: string;
}

export interface DateRangePickerAria extends DatePickerAria {
  /** Pass to `useDateField` for the start field. */
  startFieldProps: DatePickerFieldProps;
  /** Pass to `useDateField` for the end field. */
  endFieldProps: DatePickerFieldProps;
}

export function useDateRangePicker(
  props: AriaDateRangePickerProps,
  state: DatePickerState,
  ref?: RefObject<HTMLElement>,
): DateRangePickerAria {
  const result = usePickerProps(props, state, ref);
  const groupId = String(result.groupProps.id);
  const { name: _name, id: _id, ...shared } = result.fieldProps;
  return {
    ...result,
    startFieldProps: {
      ...shared,
      id: `${groupId}-start`,
      'aria-label': typeof props.startLabel === 'string' ? props.startLabel : 'Start date',
      name: props.startName,
    },
    endFieldProps: {
      ...shared,
      id: `${groupId}-end`,
      'aria-label': typeof props.endLabel === 'string' ? props.endLabel : 'End date',
      name: props.endName,
      autoFocus: false,
    },
  };
}
