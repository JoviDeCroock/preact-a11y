import { fireEvent, render, screen } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { act } from 'preact/test-utils';
import { useRef } from 'preact/hooks';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../src';
import { Checkbox, Radio, RadioGroup, Switch } from '../src/components';
import { Form } from '../src/forms/Form';
import { useCheckbox } from '../src/hooks/useCheckbox';
import { useRadio } from '../src/hooks/useRadio';
import { useRadioGroup } from '../src/hooks/useRadioGroup';

function submit(form: HTMLFormElement) {
  act(() => {
    form.checkValidity();
  });
}

describe('Checkbox', () => {
  it('passes DOM props, name, value, and form attributes to the input', () => {
    render(
      <Checkbox data-testid="box" name="terms" value="yes" form="other" id="terms">
        Accept
      </Checkbox>,
    );
    const checkbox = screen.getByRole('checkbox', { name: 'Accept' });
    expect(checkbox).toHaveAttribute('data-testid', 'box');
    expect(checkbox).toHaveAttribute('name', 'terms');
    expect(checkbox).toHaveAttribute('value', 'yes');
    expect(checkbox).toHaveAttribute('form', 'other');
    expect(checkbox).toHaveAttribute('id', 'terms');
  });

  it('omits the value attribute when no value is given', () => {
    render(<Checkbox>Accept</Checkbox>);
    expect(screen.getByRole('checkbox')).not.toHaveAttribute('value');
  });

  it('supports controlled selection', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <Checkbox isSelected={false} onChange={onChange}>
        Accept
      </Checkbox>,
    );
    const checkbox = screen.getByRole('checkbox');
    await user.click(checkbox);
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(checkbox).not.toBeChecked();
    rerender(
      <Checkbox isSelected onChange={onChange}>
        Accept
      </Checkbox>,
    );
    expect(checkbox).toBeChecked();
    expect(checkbox.closest('label')).toHaveAttribute('data-selected');
  });

  it('toggles with the Space key', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Checkbox onChange={onChange}>Accept</Checkbox>);
    await user.tab();
    await user.keyboard(' ');
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole('checkbox')).toBeChecked();
  });

  it('keeps the native indeterminate property in sync', async () => {
    const user = userEvent.setup();
    render(
      <Checkbox isIndeterminate defaultSelected={false}>
        Select all
      </Checkbox>,
    );
    const checkbox = screen.getByRole('checkbox') as HTMLInputElement;
    expect(checkbox.indeterminate).toBe(true);
    expect(checkbox.closest('label')).toHaveAttribute('data-indeterminate');
    await user.click(checkbox);
    // A controlled indeterminate state survives user interaction.
    expect(checkbox.indeterminate).toBe(true);
    expect(checkbox).toBePartiallyChecked();
  });

  it('supports disabled state', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <Checkbox isDisabled onChange={onChange}>
        Accept
      </Checkbox>,
    );
    const checkbox = screen.getByRole('checkbox');
    expect(checkbox).toBeDisabled();
    expect(checkbox.closest('label')).toHaveAttribute('data-disabled');
    await user.click(checkbox);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('supports read-only state', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <Checkbox isReadOnly defaultSelected onChange={onChange}>
        Accept
      </Checkbox>,
    );
    const checkbox = screen.getByRole('checkbox');
    expect(checkbox).toHaveAttribute('aria-readonly', 'true');
    expect(checkbox.closest('label')).toHaveAttribute('data-readonly');
    await user.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('supports invalid state and error messages', () => {
    render(
      <Checkbox isInvalid errorMessage="You must accept" description="Required to continue">
        Accept
      </Checkbox>,
    );
    const checkbox = screen.getByRole('checkbox');
    expect(checkbox).toHaveAttribute('aria-invalid', 'true');
    expect(checkbox.closest('label')).toHaveAttribute('data-invalid');
    expect(checkbox).toHaveAccessibleDescription('Required to continue You must accept');
  });

  it('updates aria-describedby when the description changes', () => {
    const { rerender } = render(<Checkbox>Accept</Checkbox>);
    const checkbox = screen.getByRole('checkbox');
    expect(checkbox).not.toHaveAttribute('aria-describedby');
    rerender(<Checkbox description="Helpful">Accept</Checkbox>);
    expect(checkbox).toHaveAccessibleDescription('Helpful');
  });

  it('uses native required validation by default and shows errors after submit', async () => {
    const user = userEvent.setup();
    render(
      <form data-testid="form">
        <Checkbox isRequired>Accept</Checkbox>
      </form>,
    );
    const checkbox = screen.getByRole('checkbox') as HTMLInputElement;
    const label = checkbox.closest('label')!;
    expect(checkbox).toHaveAttribute('required');
    expect(checkbox).not.toHaveAttribute('aria-required');
    expect(label).toHaveAttribute('data-required');
    expect(checkbox).not.toHaveAttribute('aria-describedby');

    submit(screen.getByTestId('form') as HTMLFormElement);
    expect(checkbox).toHaveAttribute('aria-invalid', 'true');
    expect(checkbox).toHaveAccessibleDescription('Constraints not satisfied');
    expect(checkbox).toHaveFocus();

    await user.click(label);
    expect(checkbox).toBeChecked();
    expect(checkbox).not.toHaveAttribute('aria-invalid');
    expect(label).not.toHaveAttribute('data-invalid');
    expect(checkbox).not.toHaveAttribute('aria-describedby');
  });

  it.each([
    ['native', false],
    ['aria', true],
  ] as const)('inherits %s validation from a Form', (validationBehavior, isValid) => {
    render(
      <Form validationBehavior={validationBehavior}>
        <Checkbox isRequired>Accept</Checkbox>
      </Form>,
    );
    const checkbox = screen.getByRole('checkbox') as HTMLInputElement;
    expect(checkbox.required).toBe(!isValid);
    expect(checkbox.form!.noValidate).toBe(isValid);
    let validity = false;
    act(() => {
      validity = checkbox.form!.checkValidity();
    });
    expect(validity).toBe(isValid);
    if (isValid) expect(checkbox).toHaveAttribute('aria-required', 'true');
  });

  it('runs validate functions natively and blocks submission', async () => {
    const user = userEvent.setup();
    render(
      <form data-testid="form">
        <Checkbox validate={(selected) => (selected ? null : 'Please opt in')}>Opt in</Checkbox>
      </form>,
    );
    const checkbox = screen.getByRole('checkbox') as HTMLInputElement;
    expect(checkbox.validationMessage).toBe('Please opt in');
    expect(checkbox).not.toHaveAttribute('aria-invalid');
    submit(screen.getByTestId('form') as HTMLFormElement);
    expect(checkbox).toHaveAccessibleDescription('Please opt in');
    await user.click(checkbox);
    expect(checkbox.validity.valid).toBe(true);
    expect(checkbox).not.toHaveAttribute('aria-invalid');
  });

  it('runs validate functions in realtime with aria validation', async () => {
    const user = userEvent.setup();
    render(
      <Checkbox
        validationBehavior="aria"
        validate={(selected) => (selected ? 'Do not select this' : null)}
        errorMessage={(validation) => `Error: ${validation.validationErrors.join(', ')}`}
      >
        Trap
      </Checkbox>,
    );
    const checkbox = screen.getByRole('checkbox');
    expect(checkbox).not.toHaveAttribute('aria-invalid');
    await user.click(checkbox);
    expect(checkbox).toHaveAttribute('aria-invalid', 'true');
    expect(checkbox).toHaveAccessibleDescription('Error: Do not select this');
  });

  it('restores the default selection when the form resets', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <form>
        <Checkbox defaultSelected onChange={onChange}>
          Accept
        </Checkbox>
        <input type="reset" value="Reset" />
      </form>,
    );
    const checkbox = screen.getByRole('checkbox');
    await user.click(checkbox);
    expect(checkbox).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(checkbox).toBeChecked();
    expect(onChange).toHaveBeenLastCalledWith(true);
  });

  it('clears displayed validation errors on form reset', async () => {
    const user = userEvent.setup();
    render(
      <form data-testid="form">
        <Checkbox isRequired>Accept</Checkbox>
        <input type="reset" value="Reset" />
      </form>,
    );
    const checkbox = screen.getByRole('checkbox');
    submit(screen.getByTestId('form') as HTMLFormElement);
    expect(checkbox).toHaveAttribute('aria-invalid', 'true');
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(checkbox).not.toHaveAttribute('aria-invalid');
  });

  it('supports aria labelling and aria-controls passthrough', () => {
    render(
      <>
        <span id="lbl">External label</span>
        <Checkbox aria-labelledby="lbl" aria-controls="panel" aria-errormessage="err" />
      </>,
    );
    const checkbox = screen.getByRole('checkbox', { name: 'External label' });
    expect(checkbox).toHaveAttribute('aria-controls', 'panel');
    expect(checkbox).toHaveAttribute('aria-errormessage', 'err');
  });

  it('merges element refs', () => {
    const ref = { current: null as HTMLInputElement | null };
    render(<Checkbox elementRef={ref}>Accept</Checkbox>);
    expect(ref.current).toBe(screen.getByRole('checkbox'));
  });

  it('returns validation state from the hook', async () => {
    const user = userEvent.setup();
    let latest: ReturnType<typeof useCheckbox> | undefined;
    function Hooked() {
      const ref = useRef<HTMLInputElement>(null);
      latest = useCheckbox(
        { 'aria-label': 'Hooked', validate: (value) => (value ? 'nope' : null) },
        ref,
      );
      return <input {...latest.inputProps} ref={ref} />;
    }
    render(<Hooked />);
    expect(latest!.isInvalid).toBe(false);
    await user.click(screen.getByRole('checkbox'));
    expect(latest!.isInvalid).toBe(true);
    expect(latest!.validationErrors).toEqual(['nope']);
    expect(latest!.validationDetails.customError).toBe(true);
  });
});

describe('Switch', () => {
  it('exposes switch semantics without aria-checked overrides', async () => {
    const user = userEvent.setup();
    render(<Switch name="wifi">Wi-Fi</Switch>);
    const toggle = screen.getByRole('switch', { name: 'Wi-Fi' });
    expect(toggle).not.toHaveAttribute('aria-checked');
    expect(toggle).toHaveAttribute('name', 'wifi');
    await user.click(toggle);
    expect(toggle).toBeChecked();
    expect(toggle.closest('label')).toHaveAttribute('data-selected');
  });

  it('supports disabled state', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <Switch isDisabled onChange={onChange}>
        Wi-Fi
      </Switch>,
    );
    const toggle = screen.getByRole('switch');
    expect(toggle).toBeDisabled();
    expect(toggle.closest('label')).toHaveAttribute('data-disabled');
    await user.click(toggle);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('supports required native validation', async () => {
    const user = userEvent.setup();
    render(
      <form data-testid="form">
        <Switch isRequired>Agree</Switch>
      </form>,
    );
    const toggle = screen.getByRole('switch');
    expect(toggle).toHaveAttribute('required');
    submit(screen.getByTestId('form') as HTMLFormElement);
    expect(toggle).toHaveAttribute('aria-invalid', 'true');
    expect(toggle).toHaveAccessibleDescription('Constraints not satisfied');
    await user.click(toggle);
    expect(toggle).not.toHaveAttribute('aria-invalid');
  });

  it('restores the default selection when the form resets', async () => {
    const user = userEvent.setup();
    render(
      <form>
        <Switch>Wi-Fi</Switch>
        <input type="reset" value="Reset" />
      </form>,
    );
    const toggle = screen.getByRole('switch');
    await user.click(toggle);
    expect(toggle).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(toggle).not.toBeChecked();
  });

  it('supports descriptions', () => {
    render(<Switch description="Uses more battery">Wi-Fi</Switch>);
    expect(screen.getByRole('switch')).toHaveAccessibleDescription('Uses more battery');
  });
});

function Pets(props: Partial<Parameters<typeof RadioGroup>[0]> = {}) {
  return (
    <RadioGroup label="Pet" {...props}>
      <Radio value="cats">Cats</Radio>
      <Radio value="dogs">Dogs</Radio>
      <Radio value="birds">Birds</Radio>
    </RadioGroup>
  );
}

function RadioItem({ value, state }: { value: string; state: any }) {
  const ref = useRef<HTMLInputElement>(null);
  const { inputProps } = useRadio({ value }, state, ref);
  return (
    <label>
      <input {...inputProps} ref={ref} />
      {value}
    </label>
  );
}

function HookRadioGroup() {
  const { radioGroupProps, labelProps, state } = useRadioGroup({
    label: 'Letters',
    defaultValue: 'b',
  });
  return (
    <div {...radioGroupProps}>
      <span {...labelProps}>Letters</span>
      <RadioItem value="a" state={state} />
      <RadioItem value="b" state={state} />
    </div>
  );
}

describe('RadioGroup', () => {
  it('renders group semantics with a span label', () => {
    render(<Pets name="pet" />);
    const group = screen.getByRole('radiogroup', { name: 'Pet' });
    expect(group).toHaveAttribute('aria-orientation', 'vertical');
    const label = document.getElementById(group.getAttribute('aria-labelledby')!)!;
    expect(label.tagName).toBe('SPAN');
    expect(label).not.toHaveAttribute('for');
    for (const radio of screen.getAllByRole('radio')) expect(radio).toHaveAttribute('name', 'pet');
  });

  it('generates a shared name when none is given', () => {
    render(<Pets />);
    const names = screen.getAllByRole('radio').map((radio) => radio.getAttribute('name'));
    expect(names[0]).toBeTruthy();
    expect(new Set(names).size).toBe(1);
  });

  it('uses a roving tab index', async () => {
    const user = userEvent.setup();
    render(<Pets />);
    const [cats, dogs, birds] = screen.getAllByRole('radio');
    for (const radio of [cats, dogs, birds]) expect(radio).toHaveAttribute('tabindex', '0');
    await user.click(dogs!);
    expect(cats).toHaveAttribute('tabindex', '-1');
    expect(dogs).toHaveAttribute('tabindex', '0');
    expect(birds).toHaveAttribute('tabindex', '-1');
  });

  it('only makes the last focused radio tabbable before a selection is made', () => {
    render(<Pets />);
    const [cats, dogs] = screen.getAllByRole('radio');
    act(() => dogs!.focus());
    expect(dogs).toHaveAttribute('tabindex', '0');
    expect(cats).toHaveAttribute('tabindex', '-1');
  });

  it('moves and selects with arrow keys, wrapping at the ends', () => {
    const onChange = vi.fn();
    render(<Pets onChange={onChange} />);
    const [cats, dogs, birds] = screen.getAllByRole('radio');
    act(() => cats!.focus());
    fireEvent.keyDown(cats!, { key: 'ArrowDown' });
    expect(dogs).toHaveFocus();
    expect(dogs).toBeChecked();
    fireEvent.keyDown(dogs!, { key: 'ArrowRight' });
    expect(birds).toBeChecked();
    fireEvent.keyDown(birds!, { key: 'ArrowDown', repeat: true });
    expect(cats).toHaveFocus();
    expect(cats).toBeChecked();
    fireEvent.keyDown(cats!, { key: 'ArrowUp' });
    expect(birds).toBeChecked();
    fireEvent.keyDown(birds!, { key: 'ArrowLeft' });
    expect(dogs).toBeChecked();
    expect(onChange.mock.calls.map(([value]) => value)).toEqual([
      'dogs',
      'birds',
      'cats',
      'birds',
      'dogs',
    ]);
  });

  it('skips disabled radios during keyboard navigation', () => {
    render(
      <RadioGroup label="Pet">
        <Radio value="cats">Cats</Radio>
        <Radio value="dogs" isDisabled>
          Dogs
        </Radio>
        <Radio value="birds">Birds</Radio>
      </RadioGroup>,
    );
    const [cats, dogs, birds] = screen.getAllByRole('radio');
    expect(dogs).not.toHaveAttribute('tabindex');
    act(() => cats!.focus());
    fireEvent.keyDown(cats!, { key: 'ArrowDown' });
    expect(birds).toHaveFocus();
  });

  it('flips left and right arrows in RTL horizontal groups', () => {
    render(
      <I18nProvider locale="ar-EG">
        <Pets orientation="horizontal" />
      </I18nProvider>,
    );
    const [cats, dogs, birds] = screen.getAllByRole('radio');
    expect(screen.getByRole('radiogroup')).toHaveAttribute('aria-orientation', 'horizontal');
    act(() => cats!.focus());
    fireEvent.keyDown(cats!, { key: 'ArrowLeft' });
    expect(dogs).toBeChecked();
    fireEvent.keyDown(dogs!, { key: 'ArrowRight' });
    expect(cats).toBeChecked();
    fireEvent.keyDown(cats!, { key: 'ArrowRight' });
    expect(birds).toBeChecked();
  });

  it('does not flip arrows for vertical groups in RTL', () => {
    render(
      <I18nProvider locale="he-IL">
        <Pets />
      </I18nProvider>,
    );
    const [cats, dogs] = screen.getAllByRole('radio');
    act(() => cats!.focus());
    fireEvent.keyDown(cats!, { key: 'ArrowRight' });
    expect(dogs).toBeChecked();
  });

  it('ignores arrow keys with modifier keys', () => {
    render(<Pets />);
    const [cats] = screen.getAllByRole('radio');
    act(() => cats!.focus());
    fireEvent.keyDown(cats!, { key: 'ArrowDown', metaKey: true });
    expect(cats).toHaveFocus();
  });

  it('supports controlled values', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Pets value="cats" onChange={onChange} />);
    await user.click(screen.getByRole('radio', { name: 'Dogs' }));
    expect(onChange).toHaveBeenLastCalledWith('dogs');
    expect(screen.getByRole('radio', { name: 'Cats' })).toBeChecked();
  });

  it('disables every radio when the group is disabled', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Pets isDisabled onChange={onChange} />);
    const group = screen.getByRole('radiogroup');
    expect(group).toHaveAttribute('aria-disabled', 'true');
    expect(group).toHaveAttribute('data-disabled');
    for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Dogs' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('supports read-only groups', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Pets isReadOnly defaultValue="cats" onChange={onChange} />);
    const group = screen.getByRole('radiogroup');
    expect(group).toHaveAttribute('aria-readonly', 'true');
    expect(screen.getByRole('radio', { name: 'Cats' }).closest('label')).toHaveAttribute(
      'data-readonly',
    );
    // (jsdom does not restore the previously checked radio after a canceled click.)
    await user.click(screen.getByRole('radio', { name: 'Dogs' }));
    expect(screen.getByRole('radio', { name: 'Dogs' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Cats' })).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Cats' }), { key: 'ArrowDown' });
    expect(screen.getByRole('radio', { name: 'Dogs' })).toHaveFocus();
    expect(screen.getByRole('radio', { name: 'Dogs' })).not.toBeChecked();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('supports invalid state', () => {
    render(<Pets isInvalid errorMessage="Pick one" />);
    const group = screen.getByRole('radiogroup');
    expect(group).toHaveAttribute('aria-invalid', 'true');
    expect(group).toHaveAttribute('data-invalid');
    expect(group).toHaveAccessibleDescription('Pick one');
    const radio = screen.getByRole('radio', { name: 'Cats' });
    expect(radio.closest('label')).toHaveAttribute('data-invalid');
    expect(radio).toHaveAccessibleDescription('Pick one');
  });

  it('supports required state', () => {
    render(<Pets isRequired />);
    const group = screen.getByRole('radiogroup');
    expect(group).toHaveAttribute('aria-required', 'true');
    expect(group).toHaveAttribute('data-required');
    expect(screen.getByRole('radio', { name: 'Cats' }).closest('label')).toHaveAttribute(
      'data-required',
    );
  });

  it('connects help text to radios', () => {
    render(<Pets description="Choose wisely" />);
    expect(screen.getByRole('radio', { name: 'Cats' })).toHaveAccessibleDescription(
      'Choose wisely',
    );
  });

  it('supports aria-describedby on a radio', () => {
    render(
      <>
        <span id="extra">Fluffy</span>
        <RadioGroup label="Pet">
          <Radio value="cats" aria-describedby="extra">
            Cats
          </Radio>
        </RadioGroup>
      </>,
    );
    expect(screen.getByRole('radio')).toHaveAccessibleDescription('Fluffy');
  });

  it('supports native required validation errors', async () => {
    const user = userEvent.setup();
    render(
      <form data-testid="form">
        <RadioGroup label="Test" isRequired>
          <Radio value="a">A</Radio>
          <Radio value="b" isDisabled>
            B
          </Radio>
        </RadioGroup>
      </form>,
    );
    const group = screen.getByRole('radiogroup');
    expect(group).not.toHaveAttribute('aria-describedby');
    const radios = screen.getAllByRole('radio') as HTMLInputElement[];
    for (const input of radios) {
      expect(input).toHaveAttribute('required');
      expect(input).not.toHaveAttribute('aria-required');
      expect(input.validity.valid).toBe(false);
    }
    submit(screen.getByTestId('form') as HTMLFormElement);
    expect(group).toHaveAttribute('data-invalid');
    expect(document.getElementById(group.getAttribute('aria-describedby')!)).toHaveTextContent(
      'Constraints not satisfied',
    );
    expect(radios[0]).toHaveFocus();

    await user.click(radios[0]!);
    for (const input of radios) expect(input.validity.valid).toBe(true);
    expect(group).not.toHaveAttribute('aria-describedby');
    expect(group).not.toHaveAttribute('data-invalid');
  });

  it('runs validate functions in realtime with aria validation', async () => {
    const user = userEvent.setup();
    render(
      <Pets
        validationBehavior="aria"
        validate={(value) => (value === 'dogs' ? 'Dogs are not allowed' : null)}
      />,
    );
    const group = screen.getByRole('radiogroup');
    await user.click(screen.getByRole('radio', { name: 'Dogs' }));
    expect(group).toHaveAttribute('aria-invalid', 'true');
    expect(group).toHaveAccessibleDescription('Dogs are not allowed');
    expect(screen.getByRole('radio', { name: 'Cats' })).not.toHaveAttribute('required');
    await user.click(screen.getByRole('radio', { name: 'Cats' }));
    expect(group).not.toHaveAttribute('aria-invalid');
  });

  it('restores the default value when the form resets', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <form>
        <Pets defaultValue="dogs" onChange={onChange} />
        <input type="reset" value="Reset" />
      </form>,
    );
    await user.click(screen.getByRole('radio', { name: 'Birds' }));
    expect(screen.getByRole('radio', { name: 'Birds' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByRole('radio', { name: 'Dogs' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Birds' })).not.toBeChecked();
    expect(onChange).toHaveBeenLastCalledWith('dogs');
  });

  it('calls focus handlers only when focus enters or leaves the group', async () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    const user = userEvent.setup();
    render(
      <>
        <Pets onFocus={onFocus} onBlur={onBlur} />
        <button>After</button>
      </>,
    );
    await user.click(screen.getByRole('radio', { name: 'Cats' }));
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Cats' }), { key: 'ArrowDown' });
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onBlur).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'After' }));
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it('supports the React Aria useRadio(props, state, ref) signature', () => {
    render(<HookRadioGroup />);
    expect(screen.getByRole('radio', { name: 'b' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'a' })).toHaveAttribute('tabindex', '-1');
    fireEvent.keyDown(screen.getByRole('radio', { name: 'b' }), { key: 'ArrowUp' });
    expect(screen.getByRole('radio', { name: 'a' })).toBeChecked();
  });

  it('keeps standalone radios working without a group', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <form>
        <Radio value="solo" name="solo" onChange={onChange}>
          Solo
        </Radio>
        <input type="reset" value="Reset" />
      </form>,
    );
    const radio = screen.getByRole('radio');
    expect(radio).not.toHaveAttribute('tabindex');
    await user.click(radio);
    expect(radio).toBeChecked();
    expect(onChange).toHaveBeenLastCalledWith('solo');
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(radio).not.toBeChecked();
  });
});
