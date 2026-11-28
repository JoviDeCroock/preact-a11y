import { act, fireEvent, render, screen } from '@testing-library/preact';
import { useRef, useState } from 'preact/hooks';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../src';
import {
  useDateField,
  useDatePicker,
  useDateRangePicker,
  useDateSegment,
  useTimeField,
  type AriaDateFieldProps,
  type AriaDateRangePickerProps,
  type AriaDateSegmentProps,
  type DateFieldState,
  type DatePickerState,
  type DateSegment,
  type DateSegmentType,
} from '../src/date/fields';

const PLACEHOLDERS: Partial<Record<DateSegmentType, string>> = {
  month: 'mm',
  day: 'dd',
  year: 'yyyy',
  hour: '––',
  minute: '––',
  dayPeriod: 'AM',
};

function text(type: DateSegmentType, value: number) {
  if (type === 'dayPeriod') return value === 0 ? 'AM' : 'PM';
  if (type === 'year') return String(value);
  return String(value).padStart(2, '0');
}

function seg(
  type: DateSegmentType,
  value: number | undefined,
  minValue?: number,
  maxValue?: number,
): DateSegment {
  if (type === 'literal') return { type, text: '/' };
  return value == null
    ? { type, text: PLACEHOLDERS[type] ?? '--', isPlaceholder: true, minValue, maxValue }
    : { type, text: text(type, value), value, minValue, maxValue };
}

const dateSegments = (month?: number, day?: number, year?: number) => [
  seg('month', month, 1, 12),
  seg('literal', undefined),
  seg('day', day, 1, 31),
  seg('literal', undefined),
  seg('year', year, 1, 9999),
];

function serialize(segments: readonly DateSegment[]) {
  const value = (type: DateSegmentType) => segments.find((s) => s.type === type)?.value;
  const [month, day, year] = [value('month'), value('day'), value('year')];
  if (month == null || day == null || year == null) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function useSegments(
  initial: DateSegment[],
  options: Partial<DateFieldState> & { stepped?: boolean } = {},
) {
  const [segments, setSegments] = useState<readonly DateSegment[]>(initial);
  const update = (type: DateSegmentType, fn: (segment: DateSegment) => DateSegment) =>
    setSegments((current) => current.map((s) => (s.type === type ? fn(s) : s)));
  const set = (type: DateSegmentType, value: number) =>
    update(type, (s) => ({ ...s, value, text: text(type, value), isPlaceholder: false }));
  const state: DateFieldState = {
    segments,
    setSegment: set,
    clearSegment: (type) =>
      update(type, (s) => ({
        ...s,
        value: undefined,
        text: PLACEHOLDERS[type] ?? '--',
        isPlaceholder: true,
      })),
    value: serialize(segments),
    defaultValue: serialize(initial),
    setValue: () => setSegments(initial),
    ...options,
  };
  if (options.stepped) {
    state.increment = (type, amount = 1) => {
      const s = segments.find((x) => x.type === type)!;
      set(type, Math.min(s.maxValue ?? Infinity, (s.value ?? 0) + amount));
    };
    state.decrement = (type, amount = 1) => {
      const s = segments.find((x) => x.type === type)!;
      set(type, Math.max(s.minValue ?? 0, (s.value ?? 0) - amount));
    };
  }
  return state;
}

function Segment({
  segment,
  state,
  ...props
}: { segment: DateSegment; state: DateFieldState } & AriaDateSegmentProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const { segmentProps } = useDateSegment(segment, state, ref, props);
  return (
    <span
      {...segmentProps}
      data-testid={segment.type === 'literal' ? undefined : segment.type}
      ref={ref}
    >
      {segment.text}
    </span>
  );
}

interface FieldProps extends AriaDateFieldProps {
  initial?: DateSegment[];
  stateOptions?: Partial<DateFieldState> & { stepped?: boolean };
  withForm?: boolean;
  time?: boolean;
}

function Field({
  initial = dateSegments(8, 15, 2026),
  stateOptions,
  withForm,
  time,
  ...props
}: FieldProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const state = useSegments(initial, stateOptions);
  const hook = time ? useTimeField : useDateField;
  const field = hook({ label: 'Travel date', inputRef, ...props }, state, ref);
  const content = (
    <>
      <span {...field.labelProps}>Travel date</span>
      <div {...field.fieldProps} data-testid="field" ref={ref}>
        {state.segments.map((segment, index) => (
          <Segment key={`${segment.type}-${index}`} segment={segment} state={state} />
        ))}
      </div>
      <input {...field.inputProps} data-testid="hidden" ref={inputRef} />
      {props.description && <span {...field.descriptionProps}>{props.description}</span>}
      {field.isInvalid && <span {...field.errorMessageProps}>{props.errorMessage}</span>}
      <output data-testid="value">{String(state.value)}</output>
    </>
  );
  return withForm ? <form data-testid="form">{content}</form> : content;
}

const $ = (type: string) => screen.getByTestId(type);
const key = (element: Element, value: string, init: Partial<KeyboardEventInit> = {}) =>
  fireEvent.keyDown(element, { key: value, ...init });
const type = (keys: string) => {
  for (const character of keys) key(document.activeElement!, character);
};
const focus = (element: HTMLElement) => act(() => element.focus());

describe('useDateField', () => {
  it('labels the group and each segment', () => {
    render(<Field description="Format: mm/dd/yyyy" />);
    const group = screen.getByRole('group', { name: 'Travel date' });
    expect(group).toHaveAccessibleDescription('Format: mm/dd/yyyy');
    const month = screen.getByRole('spinbutton', { name: 'month, Travel date' });
    expect(month).toHaveAttribute('aria-valuenow', '8');
    expect(month).toHaveAttribute('aria-valuemin', '1');
    expect(month).toHaveAttribute('aria-valuemax', '12');
    expect(month).toHaveAttribute('aria-valuetext', '08 – August');
    expect(month).toHaveAttribute('inputmode', 'numeric');
    expect(month).toHaveAttribute('contenteditable', 'true');
    expect(month).toHaveAccessibleDescription('Format: mm/dd/yyyy');
    // Only the first segment carries the description.
    expect(screen.getByRole('spinbutton', { name: 'day, Travel date' })).not.toHaveAttribute(
      'aria-describedby',
    );
    expect(screen.getAllByText('/')[0]).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByText('Travel date')?.tagName).toBe('SPAN');
  });

  it('combines aria-label with the visible label and localizes segment names', () => {
    const { unmount } = render(<Field aria-label="Departure" />);
    expect($('month')).toHaveAccessibleName('month, Departure, Travel date');
    unmount();
    render(
      <I18nProvider locale="de-DE">
        <Field label={undefined} aria-label="Abreise" />
      </I18nProvider>,
    );
    expect($('month')).toHaveAccessibleName('Monat, Abreise');
    expect($('day')).toHaveAccessibleName('Tag, Abreise');
  });

  it('describes placeholders as empty', () => {
    render(<Field initial={dateSegments()} />);
    expect($('month')).toHaveAttribute('aria-valuetext', 'Empty');
    expect($('month')).toHaveAttribute('data-placeholder', 'true');
    expect($('month')).not.toHaveAttribute('aria-valuenow');
    expect($('hidden')).toHaveValue('');
  });

  it('types digits and auto-advances when a segment is complete', () => {
    render(<Field initial={dateSegments()} />);
    focus($('month'));
    type('1');
    expect($('month')).toHaveTextContent('01');
    expect($('month')).toHaveFocus();
    type('2');
    expect($('month')).toHaveTextContent('12');
    expect($('day')).toHaveFocus();
    type('4');
    expect($('day')).toHaveTextContent('04');
    expect($('year')).toHaveFocus();
    type('2026');
    expect($('year')).toHaveTextContent('2026');
    expect($('value')).toHaveTextContent('2026-12-04');
    expect($('hidden')).toHaveValue('2026-12-04');
  });

  it('restarts from the typed digit when the number would overflow', () => {
    render(<Field initial={dateSegments()} />);
    focus($('month'));
    type('1');
    type('5');
    expect($('month')).toHaveTextContent('05');
    expect($('day')).toHaveFocus();
    focus($('month'));
    type('3');
    expect($('month')).toHaveTextContent('03');
    expect($('day')).toHaveFocus();
  });

  it('ignores non-digit keys and modifier shortcuts', () => {
    render(<Field />);
    focus($('month'));
    type('x');
    key($('month'), '1', { ctrlKey: true });
    key($('month'), 'Tab');
    expect($('month')).toHaveTextContent('08');
  });

  it('steps with arrows, wrapping at the bounds', () => {
    render(<Field initial={dateSegments(12, 1, 2026)} />);
    key($('month'), 'ArrowUp');
    expect($('month')).toHaveTextContent('01');
    key($('month'), 'ArrowDown');
    expect($('month')).toHaveTextContent('12');
    key($('day'), 'ArrowDown');
    expect($('day')).toHaveTextContent('31');
  });

  it('starts empty segments from the bound in the direction of travel', () => {
    render(<Field initial={dateSegments()} />);
    key($('month'), 'ArrowUp');
    expect($('month')).toHaveTextContent('01');
    key($('day'), 'ArrowDown');
    expect($('day')).toHaveTextContent('31');
  });

  it('pages by segment-specific steps and jumps with Home/End', () => {
    render(<Field initial={dateSegments(11, 28, 2026)} />);
    key($('month'), 'PageUp');
    expect($('month')).toHaveTextContent('01');
    key($('month'), 'PageDown');
    expect($('month')).toHaveTextContent('11');
    key($('day'), 'PageUp');
    expect($('day')).toHaveTextContent('04');
    key($('year'), 'PageUp');
    expect($('year')).toHaveTextContent('2031');
    key($('month'), 'End');
    expect($('month')).toHaveTextContent('12');
    key($('month'), 'Home');
    expect($('month')).toHaveTextContent('01');
  });

  it('delegates stepping to state increment/decrement when provided', () => {
    render(<Field stateOptions={{ stepped: true }} initial={dateSegments(5, 10, 2026)} />);
    key($('day'), 'PageUp');
    expect($('day')).toHaveTextContent('17');
    key($('day'), 'ArrowDown');
    expect($('day')).toHaveTextContent('16');
    key($('month'), 'PageDown');
    expect($('month')).toHaveTextContent('03');
  });

  it('deletes digits with Backspace, then clears, then moves to the previous segment', () => {
    render(<Field />);
    focus($('day'));
    key($('day'), 'Backspace');
    expect($('day')).toHaveTextContent('01');
    key($('day'), 'Backspace');
    expect($('day')).toHaveTextContent('dd');
    expect($('day')).toHaveAttribute('data-placeholder', 'true');
    expect($('value')).toHaveTextContent('null');
    key($('day'), 'Delete');
    expect($('month')).toHaveFocus();
  });

  it('continues typing after a Backspace', () => {
    render(<Field />);
    focus($('day'));
    key($('day'), 'Backspace');
    type('2');
    expect($('day')).toHaveTextContent('12');
    expect($('year')).toHaveFocus();
  });

  it('moves between segments with Left and Right', () => {
    render(<Field />);
    focus($('month'));
    key($('month'), 'ArrowRight');
    expect($('day')).toHaveFocus();
    key($('day'), 'ArrowRight');
    expect($('year')).toHaveFocus();
    key($('year'), 'ArrowRight');
    expect($('year')).toHaveFocus();
    key($('year'), 'ArrowLeft');
    expect($('day')).toHaveFocus();
  });

  it('moves by visual position in RTL', () => {
    render(
      <I18nProvider locale="ar-EG">
        <Field />
      </I18nProvider>,
    );
    // Visually: year | day | month from left to right.
    const positions = { month: 200, day: 100, year: 0 };
    for (const [name, left] of Object.entries(positions)) {
      $(name).getBoundingClientRect = () => ({ left }) as DOMRect;
    }
    expect($('month').style.direction).toBe('ltr');
    expect($('month').style.unicodeBidi).toBe('embed');
    focus($('month'));
    key($('month'), 'ArrowLeft');
    expect($('day')).toHaveFocus();
    key($('day'), 'ArrowLeft');
    expect($('year')).toHaveFocus();
    key($('year'), 'ArrowRight');
    expect($('day')).toHaveFocus();
  });

  it('falls back to DOM order in RTL when layout is unavailable', () => {
    render(
      <I18nProvider locale="he-IL">
        <Field />
      </I18nProvider>,
    );
    focus($('day'));
    key($('day'), 'ArrowLeft');
    expect($('year')).toHaveFocus();
  });

  it('blocks editing and focus when disabled', () => {
    render(<Field isDisabled />);
    const group = screen.getByRole('group');
    expect(group).toHaveAttribute('aria-disabled', 'true');
    expect($('month')).not.toHaveAttribute('tabindex');
    expect($('month')).toHaveAttribute('aria-disabled', 'true');
    expect($('month')).not.toHaveAttribute('contenteditable', 'true');
    expect($('month')).not.toHaveAttribute('inputmode');
    key($('month'), 'ArrowUp');
    type('3');
    expect($('month')).toHaveTextContent('08');
    expect($('hidden')).toBeDisabled();
  });

  it('allows focus but not edits when read only', () => {
    render(<Field isReadOnly />);
    expect($('month')).toHaveAttribute('tabindex', '0');
    expect($('month')).toHaveAttribute('aria-readonly', 'true');
    key($('month'), 'ArrowUp');
    key($('month'), 'End');
    key($('month'), 'Backspace');
    focus($('month'));
    type('3');
    expect($('month')).toHaveTextContent('08');
  });

  it('honors disabled/read-only on the state and individual segments', () => {
    function Custom() {
      const ref = useRef<HTMLDivElement>(null);
      const state = useSegments(dateSegments(8, 15, 2026), { isReadOnly: true });
      const field = useDateField({ 'aria-label': 'Custom' }, state, ref);
      return (
        <div {...field.fieldProps} ref={ref}>
          <Segment segment={state.segments[0]!} state={state} />
          <Segment segment={{ ...state.segments[2]!, isEditable: false }} state={state} />
        </div>
      );
    }
    render(<Custom />);
    expect(screen.getByRole('group')).toHaveAttribute('aria-readonly', 'true');
    expect($('month')).toHaveAttribute('aria-readonly', 'true');
    expect($('day')).toHaveAttribute('aria-readonly', 'true');
    expect($('day')).toHaveAttribute('role', 'spinbutton');
  });

  it('marks segments invalid and describes every segment while invalid', () => {
    render(<Field isInvalid errorMessage="Date is in the past" />);
    expect(screen.getByRole('group')).toHaveAttribute('aria-invalid', 'true');
    expect($('month')).toHaveAttribute('aria-invalid', 'true');
    expect($('day')).toHaveAccessibleDescription('Date is in the past');
  });

  it('reads invalid and required from the state', () => {
    render(<Field stateOptions={{ isInvalid: true, isRequired: true }} />);
    expect($('day')).toHaveAttribute('aria-invalid', 'true');
    expect($('day')).toHaveAttribute('aria-required', 'true');
  });

  it('serializes the value into a named hidden input', () => {
    render(<Field name="departure" form="trip" />);
    const hidden = $('hidden');
    expect(hidden).toHaveAttribute('type', 'hidden');
    expect(hidden).toHaveAttribute('name', 'departure');
    expect(hidden).toHaveAttribute('form', 'trip');
    expect(hidden).toHaveValue('2026-08-15');
    key($('day'), 'ArrowUp');
    expect(hidden).toHaveValue('2026-08-16');
  });

  it('uses a required hidden text input for native validation', () => {
    render(<Field validationBehavior="native" isRequired initial={dateSegments()} />);
    const hidden = $('hidden') as HTMLInputElement;
    expect(hidden).toHaveAttribute('type', 'text');
    expect(hidden).toHaveAttribute('hidden');
    expect(hidden).toBeRequired();
    expect(hidden.validity.valueMissing).toBe(true);
  });

  it('restores the default value when the form resets', async () => {
    render(<Field withForm />);
    key($('day'), 'ArrowUp');
    expect($('hidden')).toHaveValue('2026-08-16');
    act(() => ($('form') as HTMLFormElement).reset());
    expect($('hidden')).toHaveValue('2026-08-15');
    expect($('day')).toHaveTextContent('15');
  });

  it('focuses the first segment on autoFocus and on label click', () => {
    const { unmount } = render(<Field autoFocus />);
    expect($('month')).toHaveFocus();
    unmount();
    render(<Field />);
    fireEvent.click(screen.getByText('Travel date'));
    expect($('month')).toHaveFocus();
  });

  it('focuses the nearest segment when the field chrome is pressed', () => {
    const { unmount } = render(<Field />);
    fireEvent.pointerDown($('field'));
    expect($('year')).toHaveFocus();
    fireEvent.pointerDown($('day'));
    expect($('year')).toHaveFocus();
    unmount();
    render(<Field initial={dateSegments(8)} />);
    fireEvent.pointerDown($('field'));
    // Skip back over the trailing placeholders to the first empty segment.
    expect($('day')).toHaveFocus();
  });

  it('reports focus entering and leaving the field', () => {
    const onFocusChange = vi.fn();
    const onBlur = vi.fn();
    render(
      <>
        <Field onFocusChange={onFocusChange} onBlur={onBlur} />
        <button>after</button>
      </>,
    );
    focus($('month'));
    focus($('day'));
    expect(onFocusChange.mock.calls).toEqual([[true]]);
    focus(screen.getByRole('button', { name: 'after' }));
    expect(onFocusChange.mock.calls).toEqual([[true], [false]]);
    expect(onBlur).toHaveBeenCalledOnce();
  });

  it('handles text from virtual keyboards via beforeinput', () => {
    render(<Field initial={dateSegments()} />);
    focus($('month'));
    fireEvent(
      $('month'),
      new InputEvent('beforeinput', {
        data: '11',
        inputType: 'insertText',
        bubbles: true,
        cancelable: true,
      }),
    );
    expect($('month')).toHaveTextContent('11');
    expect($('day')).toHaveFocus();
    fireEvent(
      $('month'),
      new InputEvent('beforeinput', {
        inputType: 'deleteContentBackward',
        bubbles: true,
        cancelable: true,
      }),
    );
    expect($('month')).toHaveTextContent('01');
  });

  it('moves focus to a sibling when the focused segment unmounts', () => {
    function Shrinking() {
      const ref = useRef<HTMLDivElement>(null);
      const [showDay, setShowDay] = useState(true);
      const state = useSegments(dateSegments(8, 15, 2026));
      const field = useDateField({ 'aria-label': 'Shrink' }, state, ref);
      return (
        <>
          <div {...field.fieldProps} ref={ref}>
            {state.segments
              .filter((segment) => showDay || segment.type !== 'day')
              .map((segment, index) => (
                <Segment key={segment.type + index} segment={segment} state={state} />
              ))}
          </div>
          <button onClick={() => setShowDay(false)}>hide</button>
        </>
      );
    }
    render(<Shrinking />);
    focus($('day'));
    fireEvent.click(screen.getByRole('button', { name: 'hide' }));
    expect($('month')).toHaveFocus();
  });
});

describe('time segments', () => {
  const timeSegments = (hour?: number, minute?: number, period?: number) => [
    seg('hour', hour, 1, 12),
    { type: 'literal' as const, text: ':' },
    seg('minute', minute, 0, 59),
    { type: 'literal' as const, text: ' ' },
    seg('dayPeriod', period, 0, 1),
  ];

  it('sets AM/PM by typing and toggles with arrows', () => {
    render(<Field time aria-label="Alarm" label={undefined} initial={timeSegments(9, 30, 0)} />);
    const period = $('dayPeriod');
    expect(period).toHaveAccessibleName('AM/PM, Alarm');
    expect(period).not.toHaveAttribute('inputmode');
    expect($('hour')).toHaveAttribute('aria-valuetext', '09 AM');
    focus(period);
    type('p');
    expect(period).toHaveTextContent('PM');
    type('x');
    expect(period).toHaveTextContent('PM');
    type('A');
    expect(period).toHaveTextContent('AM');
    key(period, 'ArrowUp');
    expect(period).toHaveTextContent('PM');
    key(period, 'ArrowUp');
    expect(period).toHaveTextContent('AM');
    key(period, 'Backspace');
    expect(period).toHaveAttribute('data-placeholder', 'true');
  });

  it('auto-advances hours and minutes', () => {
    render(<Field time initial={timeSegments()} />);
    focus($('hour'));
    type('2');
    expect($('minute')).toHaveFocus();
    type('5');
    expect($('minute')).toHaveFocus();
    type('9');
    expect($('minute')).toHaveTextContent('59');
    expect($('dayPeriod')).toHaveFocus();
    type('p');
    expect($('dayPeriod')).toHaveTextContent('PM');
  });

  it('defaults day period stepping to 0–1 without explicit bounds', () => {
    render(<Field time initial={[{ type: 'dayPeriod', text: 'AM', value: 0 }]} />);
    key($('dayPeriod'), 'ArrowDown');
    expect($('dayPeriod')).toHaveTextContent('PM');
  });

  it('renders time zone names as read-only text boxes', () => {
    render(
      <Field
        time
        initial={[seg('hour', 9, 1, 12), { type: 'timeZoneName', text: 'PST', isEditable: false }]}
      />,
    );
    const zone = $('timeZoneName');
    expect(zone).toHaveAttribute('role', 'textbox');
    expect(zone).not.toHaveAttribute('aria-valuetext');
    expect(zone).toHaveAttribute('aria-readonly', 'true');
    expect(zone).toHaveAccessibleName('time zone, Travel date');
  });
});

function Picker({ range, ...props }: AriaDateRangePickerProps & { range?: boolean }) {
  const [isOpen, setOpen] = useState(false);
  const state: DatePickerState = {
    isOpen,
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen((value) => !value),
  };
  const groupRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const fieldState = useSegments(dateSegments(8, 15, 2026));
  const endState = useSegments(dateSegments(8, 20, 2026));
  const picker = (range ? useDateRangePicker : useDatePicker)(props, state, groupRef);
  const startProps = range
    ? (picker as ReturnType<typeof useDateRangePicker>).startFieldProps
    : picker.fieldProps;
  const field = useDateField(startProps, fieldState, fieldRef);
  const end = useDateField(
    range ? (picker as ReturnType<typeof useDateRangePicker>).endFieldProps : {},
    endState,
    endRef,
  );
  return (
    <>
      <span {...picker.labelProps}>{props.label}</span>
      <div {...picker.groupProps} data-testid="group" ref={groupRef}>
        <div {...field.fieldProps} data-testid="field" ref={fieldRef}>
          {fieldState.segments.map((segment, index) => (
            <Segment key={index} segment={segment} state={fieldState} />
          ))}
        </div>
        <input {...field.inputProps} data-testid="start-input" />
        {range && (
          <div {...end.fieldProps} data-testid="end-field" ref={endRef}>
            {endState.segments.map((segment, index) => (
              <Segment key={index} segment={segment} state={endState} />
            ))}
            <input {...end.inputProps} data-testid="end-input" />
          </div>
        )}
        <button {...picker.buttonProps}>📅</button>
      </div>
      {isOpen && (
        <div {...picker.dialogProps}>
          <output data-testid="calendar-props">{JSON.stringify(picker.calendarProps)}</output>
        </div>
      )}
    </>
  );
}

describe('useDatePicker', () => {
  it('labels the group, field segments, and trigger', () => {
    render(<Picker label="Deadline" name="deadline" />);
    const group = screen.getByRole('group', { name: 'Deadline' });
    expect($('field')).toHaveAttribute('role', 'presentation');
    const month = screen.getAllByRole('spinbutton')[0]!;
    expect(month).toHaveAccessibleName('month, Deadline');
    const button = screen.getByRole('button', { name: 'Calendar Deadline' });
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).not.toHaveAttribute('aria-controls');
    expect(group).toContainElement(button);
    expect($('start-input')).toHaveAttribute('name', 'deadline');
  });

  it('opens and closes the dialog from the trigger and links it', () => {
    render(<Picker label="Deadline" minValue={{ year: 2026, month: 1, day: 1 }} />);
    const button = screen.getByRole('button', { name: /Calendar/ });
    fireEvent.click(button);
    const dialog = screen.getByRole('dialog', { name: 'Calendar Deadline' });
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(button).toHaveAttribute('aria-controls', dialog.id);
    expect(JSON.parse($('calendar-props').textContent!)).toMatchObject({
      autoFocus: true,
      minValue: { year: 2026, month: 1, day: 1 },
    });
    fireEvent.click(button);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens with Alt+ArrowDown and closes with Escape, returning focus to the field', async () => {
    render(<Picker label="Deadline" />);
    const month = screen.getAllByRole('spinbutton')[0]!;
    focus(month);
    key(month, 'ArrowDown', { altKey: true });
    expect(month).toHaveTextContent('08');
    const dialog = screen.getByRole('dialog');
    key(dialog, 'Escape');
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getAllByRole('spinbutton')[2]).toHaveFocus();
    key(month, 'ArrowUp', { altKey: true });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('disables the trigger and keyboard opening when disabled or read only', () => {
    const { unmount } = render(<Picker label="Deadline" isDisabled />);
    expect(screen.getByRole('button', { name: /Calendar/ })).toBeDisabled();
    expect(screen.getByRole('group')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getAllByRole('spinbutton')[0]).not.toHaveAttribute('tabindex');
    key(screen.getAllByRole('spinbutton')[0]!, 'ArrowDown', { altKey: true });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    unmount();
    render(<Picker label="Deadline" isReadOnly />);
    expect(screen.getByRole('button', { name: /Calendar/ })).toBeDisabled();
    expect(screen.getAllByRole('spinbutton')[0]).toHaveAttribute('aria-readonly', 'true');
  });

  it('focuses the field when the label is clicked', () => {
    render(<Picker label="Deadline" />);
    fireEvent.click(screen.getByText('Deadline'));
    expect(screen.getAllByRole('spinbutton')[0]).toHaveFocus();
  });

  it('uses aria-label when there is no visible label', () => {
    render(<Picker aria-label="Due" />);
    expect(screen.getByRole('group', { name: 'Due' })).toBeInTheDocument();
    expect(screen.getAllByRole('spinbutton')[0]).toHaveAccessibleName('month, Due');
  });

  it('links descriptions and errors', () => {
    render(<Picker label="Deadline" isInvalid errorMessage="Too late" description="Due date" />);
    const group = screen.getByRole('group');
    expect(group).toHaveAttribute('aria-invalid', 'true');
    expect(group.getAttribute('aria-describedby')).toContain('-error');
    expect(screen.getAllByRole('spinbutton')[0]).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('useDateRangePicker', () => {
  it('labels start and end fields and names their inputs', () => {
    render(
      <Picker
        range
        label="Trip"
        startLabel="Depart"
        endLabel="Return"
        startName="from"
        endName="to"
      />,
    );
    const spinbuttons = screen.getAllByRole('spinbutton');
    expect(spinbuttons[0]).toHaveAccessibleName('month, Depart, Trip');
    expect(spinbuttons[3]).toHaveAccessibleName('month, Return, Trip');
    expect($('start-input')).toHaveAttribute('name', 'from');
    expect($('end-input')).toHaveAttribute('name', 'to');
    expect($('end-input')).toHaveValue('2026-08-20');
  });

  it('defaults the start and end labels', () => {
    render(<Picker range aria-label="Stay" />);
    const spinbuttons = screen.getAllByRole('spinbutton');
    expect(spinbuttons[0]).toHaveAccessibleName('month, Start date, Stay');
    expect(spinbuttons[3]).toHaveAccessibleName('month, End date, Stay');
  });
});
