import { act, fireEvent, render, screen } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'preact/hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../src';
import { NumberField, type NumberFieldProps } from '../src/components';
import { Form } from '../src/forms/Form';
import { NumberParser, snapValueToStep } from '../src/forms/numberParser';
import { useNumberField } from '../src/forms/useNumberField';

function Field(props: Partial<NumberFieldProps>) {
  return <NumberField label="Amount" {...props} />;
}

function input() {
  return screen.getByRole('spinbutton') as HTMLInputElement;
}

function increment() {
  return screen.getByRole('button', { name: /^Increase/ });
}

function decrement() {
  return screen.getByRole('button', { name: /^Decrease/ });
}

afterEach(() => {
  vi.useRealTimers();
});

describe('NumberParser', () => {
  it('parses locale formats, currencies, percents and units', () => {
    expect(new NumberParser('en-US').parse('1,234.5')).toBe(1234.5);
    expect(new NumberParser('de-DE').parse('1.234,5')).toBe(1234.5);
    expect(new NumberParser('fr-FR').parse('1 234,5')).toBe(1234.5);
    expect(new NumberParser('en-US').parse('−12')).toBe(-12);
    expect(
      new NumberParser('en-US', { style: 'currency', currency: 'USD' }).parse('$1,000.25'),
    ).toBe(1000.25);
    expect(
      new NumberParser('en-US', {
        style: 'currency',
        currency: 'EUR',
        currencySign: 'accounting',
      }).parse('(€5.00)'),
    ).toBe(-5);
    expect(new NumberParser('en-US', { style: 'percent' }).parse('45%')).toBe(0.45);
    expect(
      new NumberParser('en-US', { style: 'unit', unit: 'inch', unitDisplay: 'long' }).parse(
        '3 inches',
      ),
    ).toBe(3);
    expect(new NumberParser('en-US').parse('abc')).toBeNaN();
    expect(new NumberParser('en-US').parse('1.2.3')).toBeNaN();
  });

  it('parses other numbering systems', () => {
    const parser = new NumberParser('ar-EG');
    expect(parser.parse('١٢٣')).toBe(123);
    expect(new NumberParser('en-US').parse('١٢')).toBe(12);
    expect(new NumberParser('en-US').getNumberingSystem('١٢')).toBe('arab');
  });

  it('validates partial input', () => {
    const parser = new NumberParser('en-US');
    expect(parser.isValidPartialNumber('')).toBe(true);
    expect(parser.isValidPartialNumber('-')).toBe(true);
    expect(parser.isValidPartialNumber('-', 0)).toBe(false);
    expect(parser.isValidPartialNumber('1.')).toBe(true);
    expect(parser.isValidPartialNumber('1,00')).toBe(true);
    expect(parser.isValidPartialNumber('1a')).toBe(false);
    expect(new NumberParser('en-US', { maximumFractionDigits: 0 }).isValidPartialNumber('1.')).toBe(
      false,
    );
    expect(
      new NumberParser('en-US', { style: 'currency', currency: 'USD' }).isValidPartialNumber('$'),
    ).toBe(true);
  });

  it('snaps values to steps relative to the minimum', () => {
    expect(snapValueToStep(7, 0, 100, 5)).toBe(5);
    expect(snapValueToStep(8, 0, 100, 5)).toBe(10);
    expect(snapValueToStep(8, 1, 100, 5)).toBe(6);
    expect(snapValueToStep(101, 0, 100, 3)).toBe(99);
    expect(snapValueToStep(0.30000000000000004, 0, 1, 0.1)).toBe(0.3);
    expect(snapValueToStep(-3, 0, 10, 1)).toBe(0);
  });
});

describe('NumberField', () => {
  it('renders spinbutton semantics with a labelled group and step buttons', () => {
    render(<Field defaultValue={5} maxValue={10} minValue={0} />);
    const field = input();
    expect(field).toHaveAccessibleName('Amount');
    expect(field).toHaveAttribute('aria-valuenow', '5');
    expect(field).toHaveAttribute('aria-valuetext', '5');
    expect(field).toHaveAttribute('aria-valuemin', '0');
    expect(field).toHaveAttribute('aria-valuemax', '10');
    expect(field).toHaveAttribute('autocomplete', 'off');
    expect(field).toHaveAttribute('autocorrect', 'off');
    expect(screen.getByRole('group')).toContainElement(field);
    expect(increment()).toHaveAccessibleName('Increase Amount');
    expect(decrement()).toHaveAccessibleName('Decrease Amount');
    expect(increment()).toHaveAttribute('aria-controls', field.id);
    expect(increment()).toHaveAttribute('tabindex', '-1');
  });

  it('labels step buttons through aria-labelledby for non-string labels', () => {
    render(<NumberField label={<b>Rich</b>} />);
    const labelId = screen.getByText('Rich').closest('label')!.id;
    expect(increment().getAttribute('aria-labelledby')).toBe(`${increment().id} ${labelId}`);
    expect(increment()).toHaveAccessibleName('Increase Rich');
  });

  it('supports custom step button labels', () => {
    render(<Field decrementAriaLabel="Less" incrementAriaLabel="More" />);
    expect(screen.getByRole('button', { name: 'More' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Less' })).toBeInTheDocument();
  });

  it('announces empty and negative values with readable text', async () => {
    const user = userEvent.setup();
    render(<Field defaultValue={-3} />);
    expect(input()).toHaveAttribute('aria-valuetext', '−3');
    await user.clear(input());
    expect(input()).toHaveAttribute('aria-valuetext', 'Empty');
    expect(input()).not.toHaveAttribute('aria-valuenow');
  });

  it('steps with arrow keys, page keys, Home and End', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Field defaultValue={5} maxValue={20} minValue={-20} onChange={onChange} step={2} />);
    // The default value snaps to the step grid starting at -20.
    expect(input()).toHaveValue('6');
    input().focus();
    await user.keyboard('{ArrowUp}');
    expect(input()).toHaveValue('8');
    await user.keyboard('{PageUp}');
    expect(input()).toHaveValue('10');
    await user.keyboard('{ArrowDown}{PageDown}');
    expect(input()).toHaveValue('6');
    await user.keyboard('{End}');
    expect(input()).toHaveValue('20');
    await user.keyboard('{Home}');
    expect(input()).toHaveValue('-20');
    expect(onChange).toHaveBeenLastCalledWith(-20);
  });

  it('starts stepping from minValue/maxValue when empty', async () => {
    const user = userEvent.setup();
    render(<Field maxValue={50} minValue={10} />);
    input().focus();
    await user.keyboard('{ArrowUp}');
    expect(input()).toHaveValue('10');
    await user.clear(input());
    await user.keyboard('{ArrowDown}');
    expect(input()).toHaveValue('50');
  });

  it('starts stepping from 0 without bounds', async () => {
    const user = userEvent.setup();
    render(<Field />);
    input().focus();
    await user.keyboard('{ArrowDown}');
    expect(input()).toHaveValue('0');
    await user.keyboard('{ArrowDown}');
    expect(input()).toHaveValue('-1');
  });

  it('ignores Home and End without bounds', async () => {
    const user = userEvent.setup();
    render(<Field defaultValue={3} />);
    input().focus();
    await user.keyboard('{Home}{End}');
    expect(input()).toHaveValue('3');
  });

  it('avoids floating point drift with decimal steps', async () => {
    const user = userEvent.setup();
    render(<Field defaultValue={0.1} step={0.2} />);
    // Snapped to the nearest step.
    expect(input()).toHaveValue('0.2');
    input().focus();
    await user.keyboard('{ArrowUp}');
    expect(input()).toHaveValue('0.4');
    await user.keyboard('{ArrowUp}');
    expect(input()).toHaveValue('0.6');
  });

  it('snaps and clamps typed values on blur', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Field maxValue={100} minValue={0} onChange={onChange} step={5} />);
    await user.type(input(), '12');
    expect(onChange).not.toHaveBeenCalled();
    await user.tab();
    expect(input()).toHaveValue('10');
    expect(onChange).toHaveBeenLastCalledWith(10);
    await user.clear(input());
    await user.type(input(), '1000');
    await user.tab();
    expect(input()).toHaveValue('100');
  });

  it('keeps typed values with commitBehavior="validate" and reports range errors', async () => {
    const user = userEvent.setup();
    render(<Field commitBehavior="validate" maxValue={10} validationBehavior="aria" />);
    await user.type(input(), '15');
    await user.tab();
    expect(input()).toHaveValue('15');
    expect(input()).toHaveAttribute('aria-invalid', 'true');
  });

  it('blocks implicit submission of an out-of-range value on Enter', () => {
    render(
      <form>
        <Field
          commitBehavior="validate"
          defaultValue={5}
          maxValue={10}
          name="amount"
          validationBehavior="native"
        />
      </form>,
    );
    const field = input() as HTMLInputElement;
    fireEvent.input(field, { target: { value: '99' } });
    let validAtSubmit: boolean | undefined;
    // Implicit submission is the keydown's default action: check validity right after handlers.
    field.addEventListener('keydown', () => {
      validAtSubmit = field.validity.valid;
    });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(validAtSubmit).toBe(false);
  });

  it('restores the previous value when the text is not a number', async () => {
    const user = userEvent.setup();
    render(<Field defaultValue={4} />);
    await user.clear(input());
    await user.type(input(), '.');
    await user.tab();
    expect(input()).toHaveValue('4');
  });

  it('clears to null when the text is emptied', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Field defaultValue={4} onChange={onChange} />);
    await user.clear(input());
    await user.tab();
    expect(input()).toHaveValue('');
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('rejects characters that can never form a number', async () => {
    const user = userEvent.setup();
    render(<Field minValue={0} />);
    await user.type(input(), '1a-2');
    expect(input()).toHaveValue('12');
  });

  it('commits with Enter without preventing form submission', async () => {
    const onSubmit = vi.fn((event: Event) => {
      event.preventDefault();
      return new FormData(event.target as HTMLFormElement).get('amount');
    });
    const user = userEvent.setup();
    render(
      <form onSubmit={onSubmit}>
        <Field name="amount" step={1} />
        <button type="submit">Save</button>
      </form>,
    );
    await user.type(input(), '2.6{Enter}');
    expect(input()).toHaveValue('3');
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.results[0]?.value).toBe('3');
  });

  it('formats values with formatOptions and the locale', async () => {
    const user = userEvent.setup();
    render(
      <I18nProvider locale="de-DE">
        <Field defaultValue={1234.5} formatOptions={{ style: 'currency', currency: 'EUR' }} />
      </I18nProvider>,
    );
    expect(input()).toHaveValue('1.234,50 €');
    await user.clear(input());
    await user.type(input(), '99,5');
    await user.tab();
    expect(input()).toHaveValue('99,50 €');
  });

  it('uses a 0.01 step for percentages', async () => {
    const user = userEvent.setup();
    render(<Field defaultValue={0.5} formatOptions={{ style: 'percent' }} />);
    expect(input()).toHaveValue('50%');
    input().focus();
    await user.keyboard('{ArrowUp}');
    expect(input()).toHaveValue('51%');
  });

  it('keeps the numbering system the user typed', async () => {
    const user = userEvent.setup();
    render(<Field />);
    await user.type(input(), '١٢');
    await user.tab();
    expect(input()).toHaveValue('١٢');
    input().focus();
    await user.keyboard('{ArrowUp}');
    expect(input()).toHaveValue('١٣');
  });

  it('replaces the value when pasting over a full selection', async () => {
    const onChange = vi.fn();
    render(<Field defaultValue={1} onChange={onChange} />);
    const field = input();
    field.focus();
    field.setSelectionRange(0, field.value.length);
    fireEvent.paste(field, { clipboardData: { getData: () => ' 42 ' } });
    await act(async () => {});
    expect(field).toHaveValue('42');
    expect(onChange).toHaveBeenLastCalledWith(42);
  });

  it('supports controlled values', async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [value, setValue] = useState<number | null>(5);
      return (
        <>
          <Field value={value} onChange={setValue} />
          <output>{String(value)}</output>
        </>
      );
    }
    render(<Controlled />);
    input().focus();
    await user.keyboard('{ArrowUp}');
    expect(input()).toHaveValue('6');
    expect(screen.getByRole('status')).toHaveTextContent('6');
  });

  it('shows the controlled value when the parent rejects a change', async () => {
    const user = userEvent.setup();
    render(<Field value={5} />);
    await user.clear(input());
    await user.type(input(), '9');
    await user.tab();
    expect(input()).toHaveValue('5');
  });

  it('disables step buttons at the bounds while keeping them focusable', async () => {
    const user = userEvent.setup();
    render(<Field defaultValue={9} maxValue={10} />);
    expect(increment()).not.toHaveAttribute('aria-disabled');
    await user.click(increment());
    expect(input()).toHaveValue('10');
    expect(increment()).toHaveAttribute('aria-disabled', 'true');
    expect(increment()).not.toBeDisabled();
    await user.click(increment());
    expect(input()).toHaveValue('10');
  });

  it('moves focus to the input when a step button is pressed with a mouse', async () => {
    const user = userEvent.setup();
    render(<Field defaultValue={1} />);
    await user.click(decrement());
    expect(input()).toHaveFocus();
    expect(input()).toHaveValue('0');
  });

  it('steps once for keyboard or programmatic clicks on the buttons', () => {
    const onChange = vi.fn();
    render(<Field defaultValue={1} onChange={onChange} />);
    act(() => increment().click());
    expect(onChange).toHaveBeenLastCalledWith(2);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('auto-repeats while a step button is held with a mouse', () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    render(<Field defaultValue={0} maxValue={5} onChange={onChange} />);
    const button = increment();
    act(() => {
      fireEvent.pointerDown(button, { button: 0, pointerId: 1, pointerType: 'mouse' });
    });
    expect(input()).toHaveValue('1');
    act(() => {
      vi.advanceTimersByTime(399);
    });
    expect(input()).toHaveValue('1');
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(input()).toHaveValue('2');
    act(() => {
      vi.advanceTimersByTime(60);
    });
    expect(input()).toHaveValue('3');
    for (let tick = 0; tick < 10; tick++) {
      act(() => {
        vi.advanceTimersByTime(60);
      });
    }
    // Stops at the maximum.
    expect(input()).toHaveValue('5');
    act(() => {
      fireEvent.pointerUp(window, { pointerId: 1 });
    });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onChange).toHaveBeenLastCalledWith(5);
  });

  it('stops repeating when the pointer is released outside the button', () => {
    vi.useFakeTimers();
    render(<Field defaultValue={0} />);
    act(() => {
      fireEvent.pointerDown(decrement(), { button: 0, pointerId: 3, pointerType: 'mouse' });
    });
    act(() => {
      fireEvent.pointerUp(document.body, { pointerId: 3 });
      vi.advanceTimersByTime(2000);
    });
    expect(input()).toHaveValue('-1');
  });

  it('steps on touch release, or repeats after a long press', () => {
    vi.useFakeTimers();
    render(<Field defaultValue={0} />);
    const button = increment();
    act(() => {
      fireEvent.pointerDown(button, { button: 0, pointerId: 2, pointerType: 'touch' });
    });
    expect(input()).toHaveValue('0');
    expect(button).toHaveFocus();
    act(() => {
      fireEvent.pointerUp(button, { pointerId: 2, pointerType: 'touch' });
    });
    expect(input()).toHaveValue('1');

    act(() => {
      fireEvent.pointerDown(button, { button: 0, pointerId: 4, pointerType: 'touch' });
      vi.advanceTimersByTime(600);
    });
    expect(input()).toHaveValue('2');
    act(() => {
      fireEvent.pointerUp(button, { pointerId: 4, pointerType: 'touch' });
    });
    // No extra step on release after spinning.
    expect(input()).toHaveValue('2');
  });

  it('steps with the scroll wheel only while focused', () => {
    render(<Field defaultValue={5} />);
    const field = input();
    fireEvent.wheel(field, { deltaY: 10 });
    expect(field).toHaveValue('5');
    act(() => field.focus());
    const event = new WheelEvent('wheel', { deltaY: 10, cancelable: true, bubbles: true });
    act(() => {
      field.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    expect(field).toHaveValue('6');
    act(() => {
      fireEvent.wheel(field, { deltaY: -10 });
    });
    expect(field).toHaveValue('5');
    act(() => {
      fireEvent.wheel(field, { deltaX: 20, deltaY: 5 });
    });
    expect(field).toHaveValue('5');
  });

  it('can disable wheel stepping', () => {
    render(<Field defaultValue={5} isWheelDisabled />);
    act(() => input().focus());
    act(() => {
      fireEvent.wheel(input(), { deltaY: 10 });
    });
    expect(input()).toHaveValue('5');
  });

  it('ignores input in disabled and read-only fields', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Field defaultValue={5} isReadOnly />);
    input().focus();
    await user.keyboard('{ArrowUp}');
    expect(input()).toHaveValue('5');
    expect(input()).toHaveAttribute('aria-readonly', 'true');
    expect(increment()).toHaveAttribute('aria-disabled', 'true');
    rerender(<Field defaultValue={5} isDisabled />);
    expect(input()).toBeDisabled();
    expect(screen.getByRole('group')).toHaveAttribute('aria-disabled', 'true');
  });

  it('submits the raw number with a hidden input and restores it on reset', async () => {
    const user = userEvent.setup();
    render(
      <form data-testid="form">
        <I18nProvider locale="de-DE">
          <Field defaultValue={1.5} name="amount" step={0.5} />
        </I18nProvider>
      </form>,
    );
    const form = screen.getByTestId('form') as HTMLFormElement;
    expect(new FormData(form).get('amount')).toBe('1.5');
    expect(input()).not.toHaveAttribute('name');
    input().focus();
    await user.keyboard('{ArrowUp}');
    expect(new FormData(form).get('amount')).toBe('2');
    await act(async () => {
      form.reset();
    });
    expect(input()).toHaveValue('1,5');
    expect(new FormData(form).get('amount')).toBe('1.5');
  });

  it('does not submit a disabled field', () => {
    render(
      <form data-testid="form">
        <Field defaultValue={3} isDisabled name="amount" />
      </form>,
    );
    expect(new FormData(screen.getByTestId('form') as HTMLFormElement).get('amount')).toBeNull();
  });

  it('supports native required validation', async () => {
    const user = userEvent.setup();
    render(
      <Form data-testid="form">
        <Field isRequired name="amount" />
      </Form>,
    );
    expect(input()).toHaveAttribute('required');
    act(() => {
      (screen.getByTestId('form') as HTMLFormElement).checkValidity();
    });
    expect(input()).toHaveAttribute('aria-invalid', 'true');
    expect(input()).toHaveFocus();
    await user.keyboard('4');
    await user.tab();
    expect(input()).not.toHaveAttribute('aria-invalid');
  });

  it('runs validate on the committed number', async () => {
    const user = userEvent.setup();
    render(
      <Field validate={(value) => (value > 10 ? 'Too many' : null)} validationBehavior="aria" />,
    );
    await user.type(input(), '11');
    await user.tab();
    expect(input()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Too many')).toBeInTheDocument();
    expect(input()).toHaveAccessibleDescription('Too many');
  });

  it('exposes state and group props from the hook', async () => {
    const user = userEvent.setup();
    function HookField() {
      const ref = useRef<HTMLInputElement>(null);
      const { inputProps, groupProps, labelProps, state } = useNumberField(
        { label: 'Count', defaultValue: 2 },
        ref,
      );
      return (
        <div {...groupProps}>
          <label {...labelProps}>Count</label>
          <input {...inputProps} ref={ref} />
          <output>{state.numberValue}</output>
        </div>
      );
    }
    render(<HookField />);
    input().focus();
    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('status')).toHaveTextContent('3');
  });
});
