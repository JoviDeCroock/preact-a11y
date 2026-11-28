import { fireEvent, render, screen } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { act } from 'preact/test-utils';
import { useRef } from 'preact/hooks';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../src';
import {
  CheckboxGroup,
  CheckboxGroupItem,
  ListBox,
  Option,
  ToggleButtonGroup,
  ToggleButtonGroupItem,
} from '../src/components';
import { Form } from '../src/forms/Form';
import { useCheckboxGroup, useCheckboxGroupItem } from '../src/groups/useCheckboxGroup';
import {
  useToggleButtonGroup,
  useToggleButtonGroupItem,
  useToggleGroupState,
} from '../src/groups/useToggleButtonGroup';

function CheckboxItem({ value, state }: { value: string; state: any }) {
  const ref = useRef<HTMLInputElement>(null);
  const { inputProps } = useCheckboxGroupItem({ value }, state, ref);
  return (
    <label>
      <input {...inputProps} ref={ref} />
      {value}
    </label>
  );
}

describe('CheckboxGroup', () => {
  it('coordinates checkbox values and shared group semantics', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <CheckboxGroup label="Permissions" name="permission" onChange={onChange}>
        <CheckboxGroupItem value="read">Read</CheckboxGroupItem>
        <CheckboxGroupItem value="write">Write</CheckboxGroupItem>
      </CheckboxGroup>,
    );

    const group = screen.getByRole('group', { name: 'Permissions' });
    expect(group).toBeInTheDocument();
    expect(group).not.toHaveAttribute('aria-orientation');
    await user.click(screen.getByRole('checkbox', { name: 'Read' }));
    await user.click(screen.getByRole('checkbox', { name: 'Write' }));
    expect(onChange.mock.calls.at(-1)?.[0]).toEqual(new Set(['read', 'write']));
    await user.click(screen.getByRole('checkbox', { name: 'Read' }));
    expect(onChange).toHaveBeenLastCalledWith(new Set(['write']));
  });

  it('shares name and value attributes for form submission', () => {
    render(
      <form>
        <CheckboxGroup label="Pets" name="pets" defaultValue={['dogs']}>
          <CheckboxGroupItem value="cats">Cats</CheckboxGroupItem>
          <CheckboxGroupItem value="dogs">Dogs</CheckboxGroupItem>
        </CheckboxGroup>
      </form>,
    );
    const cats = screen.getByRole('checkbox', { name: 'Cats' });
    expect(cats).toHaveAttribute('name', 'pets');
    expect(cats).toHaveAttribute('value', 'cats');
    const form = cats.closest('form')!;
    expect(new FormData(form).getAll('pets')).toEqual(['dogs']);
  });

  it('supports controlled values', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <CheckboxGroup label="Pets" value={['cats']} onChange={onChange}>
        <CheckboxGroupItem value="cats">Cats</CheckboxGroupItem>
        <CheckboxGroupItem value="dogs">Dogs</CheckboxGroupItem>
      </CheckboxGroup>,
    );
    await user.click(screen.getByRole('checkbox', { name: 'Dogs' }));
    expect(onChange).toHaveBeenLastCalledWith(new Set(['cats', 'dogs']));
    expect(screen.getByRole('checkbox', { name: 'Dogs' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Cats' })).toBeChecked();
  });

  it('disables every checkbox when the group is disabled', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <CheckboxGroup label="Pets" isDisabled onChange={onChange}>
        <CheckboxGroupItem value="cats">Cats</CheckboxGroupItem>
        <CheckboxGroupItem value="dogs">Dogs</CheckboxGroupItem>
      </CheckboxGroup>,
    );
    const group = screen.getByRole('group');
    expect(group).toHaveAttribute('aria-disabled', 'true');
    expect(group).toHaveAttribute('data-disabled');
    for (const checkbox of screen.getAllByRole('checkbox')) expect(checkbox).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'Cats' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('supports disabling a single checkbox', () => {
    render(
      <CheckboxGroup label="Pets">
        <CheckboxGroupItem value="cats">Cats</CheckboxGroupItem>
        <CheckboxGroupItem value="dogs" isDisabled>
          Dogs
        </CheckboxGroupItem>
      </CheckboxGroup>,
    );
    expect(screen.getByRole('group')).not.toHaveAttribute('aria-disabled');
    expect(screen.getByRole('checkbox', { name: 'Cats' })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: 'Dogs' })).toBeDisabled();
  });

  it('marks checkboxes read-only and blocks changes', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <CheckboxGroup label="Pets" isReadOnly defaultValue={['cats']} onChange={onChange}>
        <CheckboxGroupItem value="cats">Cats</CheckboxGroupItem>
        <CheckboxGroupItem value="dogs">Dogs</CheckboxGroupItem>
      </CheckboxGroup>,
    );
    expect(screen.getByRole('group')).toHaveAttribute('aria-readonly', 'true');
    const dogs = screen.getByRole('checkbox', { name: 'Dogs' });
    expect(dogs).toHaveAttribute('aria-readonly', 'true');
    await user.click(dogs);
    await user.click(screen.getByRole('checkbox', { name: 'Cats' }));
    expect(dogs).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Cats' })).toBeChecked();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('connects help text to the group and each checkbox', () => {
    render(
      <CheckboxGroup label="Pets" description="Pick any" errorMessage="Pick one" isInvalid>
        <CheckboxGroupItem value="cats">Cats</CheckboxGroupItem>
      </CheckboxGroup>,
    );
    const group = screen.getByRole('group', { name: 'Pets' });
    expect(group).toHaveAccessibleDescription('Pick any Pick one');
    expect(group).toHaveAttribute('data-invalid');
    expect(group).not.toHaveAttribute('aria-invalid');
    const checkbox = screen.getByRole('checkbox', { name: 'Cats' });
    expect(checkbox).toHaveAttribute('aria-invalid', 'true');
    expect(checkbox).toHaveAccessibleDescription('Pick one Pick any');
  });

  it('supports aria-describedby on a checkbox', () => {
    render(
      <>
        <span id="extra">Extra</span>
        <CheckboxGroup label="Pets" description="Pick any">
          <CheckboxGroupItem value="cats" aria-describedby="extra">
            Cats
          </CheckboxGroupItem>
        </CheckboxGroup>
      </>,
    );
    expect(screen.getByRole('checkbox')).toHaveAccessibleDescription('Extra Pick any');
  });

  it('requires a selection with native validation and clears the error once checked', async () => {
    const user = userEvent.setup();
    render(
      <form data-testid="form">
        <CheckboxGroup label="Pets" isRequired>
          <CheckboxGroupItem value="cats">Cats</CheckboxGroupItem>
          <CheckboxGroupItem value="dogs">Dogs</CheckboxGroupItem>
        </CheckboxGroup>
      </form>,
    );
    const group = screen.getByRole('group');
    const checkboxes = screen.getAllByRole('checkbox');
    for (const checkbox of checkboxes) {
      expect(checkbox).toHaveAttribute('required');
      expect(checkbox).not.toHaveAttribute('aria-required');
      expect((checkbox as HTMLInputElement).validity.valid).toBe(false);
    }
    expect(group).not.toHaveAttribute('aria-describedby');

    act(() => {
      (screen.getByTestId('form') as HTMLFormElement).checkValidity();
    });
    expect(group).toHaveAttribute('data-invalid');
    const errorId = group.getAttribute('aria-describedby')!;
    expect(document.getElementById(errorId)).toHaveTextContent('Constraints not satisfied');
    expect(checkboxes[0]).toHaveFocus();
    expect(checkboxes[1]!.getAttribute('aria-describedby')).toContain(errorId);

    await user.click(checkboxes[1]!);
    for (const checkbox of checkboxes) {
      expect(checkbox).not.toHaveAttribute('required');
      expect((checkbox as HTMLInputElement).validity.valid).toBe(true);
    }
    expect(group).not.toHaveAttribute('data-invalid');
    expect(group).not.toHaveAttribute('aria-describedby');
  });

  it('uses aria-required with aria validation', () => {
    render(
      <Form validationBehavior="aria">
        <CheckboxGroup label="Pets" isRequired>
          <CheckboxGroupItem value="cats">Cats</CheckboxGroupItem>
        </CheckboxGroup>
      </Form>,
    );
    const checkbox = screen.getByRole('checkbox');
    expect(checkbox).not.toHaveAttribute('required');
    expect(checkbox).toHaveAttribute('aria-required', 'true');
    expect(checkbox.closest('form')!.checkValidity()).toBe(true);
  });

  it('runs group validate functions in realtime with aria validation', async () => {
    const user = userEvent.setup();
    render(
      <CheckboxGroup
        label="Pets"
        validationBehavior="aria"
        validate={(values) => (values.includes('dogs') ? 'No dogs allowed' : null)}
      >
        <CheckboxGroupItem value="cats">Cats</CheckboxGroupItem>
        <CheckboxGroupItem value="dogs">Dogs</CheckboxGroupItem>
      </CheckboxGroup>,
    );
    const group = screen.getByRole('group');
    expect(group).not.toHaveAttribute('data-invalid');
    await user.click(screen.getByRole('checkbox', { name: 'Dogs' }));
    expect(group).toHaveAttribute('data-invalid');
    expect(group).toHaveAccessibleDescription('No dogs allowed');
    expect(screen.getByRole('checkbox', { name: 'Cats' })).toHaveAttribute('aria-invalid', 'true');
    await user.click(screen.getByRole('checkbox', { name: 'Dogs' }));
    expect(group).not.toHaveAttribute('data-invalid');
  });

  it('shows group validate errors natively only after submit', async () => {
    const user = userEvent.setup();
    render(
      <form data-testid="form">
        <CheckboxGroup label="Pets" validate={(values) => (values.length < 2 ? 'Pick two' : null)}>
          <CheckboxGroupItem value="cats">Cats</CheckboxGroupItem>
          <CheckboxGroupItem value="dogs">Dogs</CheckboxGroupItem>
        </CheckboxGroup>
      </form>,
    );
    const group = screen.getByRole('group');
    const [cats, dogs] = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(cats!.validationMessage).toBe('Pick two');
    expect(group).not.toHaveAttribute('data-invalid');
    act(() => {
      (screen.getByTestId('form') as HTMLFormElement).checkValidity();
    });
    expect(group).toHaveAttribute('data-invalid');
    expect(group).toHaveAccessibleDescription('Pick two');
    await user.click(cats!);
    await user.click(dogs!);
    expect(cats!.validity.valid).toBe(true);
    expect(group).not.toHaveAttribute('data-invalid');
  });

  it('shows server errors from a Form until the value changes', async () => {
    const user = userEvent.setup();
    render(
      <Form validationErrors={{ pets: 'Server says no' }}>
        <CheckboxGroup label="Pets" name="pets">
          <CheckboxGroupItem value="cats">Cats</CheckboxGroupItem>
        </CheckboxGroup>
      </Form>,
    );
    const group = screen.getByRole('group');
    expect(group).toHaveAccessibleDescription('Server says no');
    await user.click(screen.getByRole('checkbox'));
    expect(group).not.toHaveAttribute('data-invalid');
  });

  it('restores the default value when the form resets', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <form>
        <CheckboxGroup label="Pets" defaultValue={['cats']} onChange={onChange}>
          <CheckboxGroupItem value="cats">Cats</CheckboxGroupItem>
          <CheckboxGroupItem value="dogs">Dogs</CheckboxGroupItem>
        </CheckboxGroup>
        <input type="reset" value="Reset" />
      </form>,
    );
    const cats = screen.getByRole('checkbox', { name: 'Cats' });
    const dogs = screen.getByRole('checkbox', { name: 'Dogs' });
    await user.click(cats);
    await user.click(dogs);
    expect(cats).not.toBeChecked();
    expect(dogs).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(cats).toBeChecked();
    expect(dogs).not.toBeChecked();
    expect(onChange).toHaveBeenLastCalledWith(new Set(['cats']));
  });

  it('calls focus handlers when focus enters and leaves the group', async () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    const onFocusChange = vi.fn();
    const user = userEvent.setup();
    render(
      <>
        <CheckboxGroup label="Pets" onFocus={onFocus} onBlur={onBlur} onFocusChange={onFocusChange}>
          <CheckboxGroupItem value="cats">Cats</CheckboxGroupItem>
          <CheckboxGroupItem value="dogs">Dogs</CheckboxGroupItem>
        </CheckboxGroup>
        <button>After</button>
      </>,
    );
    await user.tab();
    await user.tab();
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onBlur).not.toHaveBeenCalled();
    await user.tab();
    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(onFocusChange.mock.calls).toEqual([[true], [false]]);
  });

  it('exposes group state to useCheckboxGroupItem with the React Aria signature', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    function Group() {
      const { groupProps, labelProps, state } = useCheckboxGroup({
        label: 'Letters',
        name: 'letters',
        onChange,
      });
      return (
        <div {...groupProps}>
          <span {...labelProps}>Letters</span>
          <CheckboxItem value="a" state={state} />
          <CheckboxItem value="b" state={state} />
        </div>
      );
    }
    render(<Group />);
    expect(screen.getByRole('group', { name: 'Letters' })).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'b' }));
    expect(onChange).toHaveBeenLastCalledWith(['b']);
    expect(screen.getByRole('checkbox', { name: 'b' })).toHaveAttribute('name', 'letters');
  });
});

function LegacyToggleGroup() {
  const ref = useRef<HTMLDivElement>(null);
  const { groupProps } = useToggleButtonGroup({ 'aria-label': 'Legacy' }, ref);
  const { buttonProps } = useToggleButtonGroupItem({ id: 'x' });
  return (
    <div {...groupProps} ref={ref}>
      <button {...buttonProps}>X</button>
    </div>
  );
}

function HookToggleGroup() {
  const ref = useRef<HTMLDivElement>(null);
  const state = useToggleGroupState({ selectionMode: 'multiple' });
  const { groupProps } = useToggleButtonGroup({ 'aria-label': 'Hooks' }, state, ref);
  return (
    <div {...groupProps} ref={ref}>
      <ToggleItem id="one" state={state} />
    </div>
  );
}

function ToggleItem({ id, state }: { id: string; state: any }) {
  const ref = useRef<HTMLButtonElement>(null);
  const { buttonProps } = useToggleButtonGroupItem({ id }, state, ref);
  return (
    <button {...buttonProps} ref={ref}>
      {id}
    </button>
  );
}

describe('ToggleButtonGroup', () => {
  it('exposes single selection as a radiogroup of radios', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <ToggleButtonGroup aria-label="Alignment" onChange={onChange}>
        <ToggleButtonGroupItem id="left">Left</ToggleButtonGroupItem>
        <ToggleButtonGroupItem id="center">Center</ToggleButtonGroupItem>
      </ToggleButtonGroup>,
    );
    const group = screen.getByRole('radiogroup', { name: 'Alignment' });
    expect(group).toHaveAttribute('aria-orientation', 'horizontal');
    const left = screen.getByRole('radio', { name: 'Left' });
    const center = screen.getByRole('radio', { name: 'Center' });
    expect(left).toHaveAttribute('aria-checked', 'false');
    expect(left).not.toHaveAttribute('aria-pressed');

    await user.click(left);
    await user.click(center);
    expect(left).toHaveAttribute('aria-checked', 'false');
    expect(center).toHaveAttribute('aria-checked', 'true');
    expect(onChange).toHaveBeenLastCalledWith(new Set(['center']));

    await user.click(center);
    expect(center).toHaveAttribute('aria-checked', 'false');
    expect(onChange).toHaveBeenLastCalledWith(new Set());
  });

  it('supports controlled single selection', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    render(
      <ToggleButtonGroup aria-label="Size" selectedKeys={[]} onSelectionChange={onSelectionChange}>
        <ToggleButtonGroupItem id="s">Small</ToggleButtonGroupItem>
        <ToggleButtonGroupItem id="l">Large</ToggleButtonGroupItem>
      </ToggleButtonGroup>,
    );
    await user.click(screen.getByRole('radio', { name: 'Large' }));
    expect(onSelectionChange).toHaveBeenCalledTimes(1);
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['l']));
    expect(screen.getByRole('radio', { name: 'Large' })).toHaveAttribute('aria-checked', 'false');
  });

  it('exposes multiple selection as a toolbar of pressed buttons', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <ToggleButtonGroup aria-label="Formatting" selectionMode="multiple" onChange={onChange}>
        <ToggleButtonGroupItem id="bold">Bold</ToggleButtonGroupItem>
        <ToggleButtonGroupItem id="italic">Italic</ToggleButtonGroupItem>
      </ToggleButtonGroup>,
    );
    expect(screen.getByRole('toolbar', { name: 'Formatting' })).toHaveAttribute(
      'aria-orientation',
      'horizontal',
    );
    const bold = screen.getByRole('button', { name: 'Bold' });
    const italic = screen.getByRole('button', { name: 'Italic' });
    expect(bold).toHaveAttribute('aria-pressed', 'false');
    await user.click(italic);
    await user.click(bold);
    expect(onChange).toHaveBeenLastCalledWith(new Set(['italic', 'bold']));
    expect(bold).toHaveAttribute('aria-pressed', 'true');
    expect(italic).toHaveAttribute('aria-pressed', 'true');
  });

  it('supports controlled multiple selection', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <ToggleButtonGroup
        aria-label="Formatting"
        selectionMode="multiple"
        value={['bold']}
        onChange={onChange}
      >
        <ToggleButtonGroupItem id="bold">Bold</ToggleButtonGroupItem>
        <ToggleButtonGroupItem id="italic">Italic</ToggleButtonGroupItem>
      </ToggleButtonGroup>,
    );
    await user.click(screen.getByRole('button', { name: 'Italic' }));
    expect(onChange).toHaveBeenLastCalledWith(new Set(['bold', 'italic']));
    expect(screen.getByRole('button', { name: 'Italic' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('can require one toggle to remain selected', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <ToggleButtonGroup
        aria-label="View"
        defaultValue={['grid']}
        disallowEmptySelection
        onChange={onChange}
      >
        <ToggleButtonGroupItem id="grid">Grid</ToggleButtonGroupItem>
        <ToggleButtonGroupItem id="list">List</ToggleButtonGroupItem>
      </ToggleButtonGroup>,
    );

    const grid = screen.getByRole('radio', { name: 'Grid' });
    await user.click(grid);
    expect(grid).toHaveAttribute('aria-checked', 'true');
    expect(onChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('radio', { name: 'List' }));
    expect(onChange).toHaveBeenLastCalledWith(new Set(['list']));
  });

  it('disables every item', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <ToggleButtonGroup aria-label="View" isDisabled onChange={onChange}>
        <ToggleButtonGroupItem id="grid">Grid</ToggleButtonGroupItem>
        <ToggleButtonGroupItem id="list">List</ToggleButtonGroupItem>
      </ToggleButtonGroup>,
    );
    const group = screen.getByRole('radiogroup');
    expect(group).toHaveAttribute('aria-disabled', 'true');
    expect(group).toHaveAttribute('data-disabled');
    for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Grid' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('moves focus with horizontal arrow keys', async () => {
    const user = userEvent.setup();
    render(
      <ToggleButtonGroup aria-label="Alignment">
        <ToggleButtonGroupItem id="left">Left</ToggleButtonGroupItem>
        <ToggleButtonGroupItem id="center">Center</ToggleButtonGroupItem>
        <ToggleButtonGroupItem id="right">Right</ToggleButtonGroupItem>
      </ToggleButtonGroup>,
    );
    const [left, center, right] = screen.getAllByRole('radio');
    await user.tab();
    expect(left).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(center).toHaveFocus();
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(right).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(center).toHaveFocus();
    await user.keyboard('{Home}');
    expect(left).toHaveFocus();
    await user.keyboard('{End}');
    expect(right).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(right).toHaveFocus();
  });

  it('moves focus with vertical arrow keys', async () => {
    const user = userEvent.setup();
    render(
      <ToggleButtonGroup aria-label="Alignment" orientation="vertical">
        <ToggleButtonGroupItem id="top">Top</ToggleButtonGroupItem>
        <ToggleButtonGroupItem id="bottom">Bottom</ToggleButtonGroupItem>
      </ToggleButtonGroup>,
    );
    expect(screen.getByRole('radiogroup')).toHaveAttribute('aria-orientation', 'vertical');
    const [top, bottom] = screen.getAllByRole('radio');
    await user.tab();
    await user.keyboard('{ArrowDown}');
    expect(bottom).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(top).toHaveFocus();
  });

  it('reverses horizontal arrow keys in RTL', async () => {
    const user = userEvent.setup();
    render(
      <I18nProvider locale="ar-EG">
        <ToggleButtonGroup aria-label="Alignment">
          <ToggleButtonGroupItem id="a">A</ToggleButtonGroupItem>
          <ToggleButtonGroupItem id="b">B</ToggleButtonGroupItem>
        </ToggleButtonGroup>
      </I18nProvider>,
    );
    const [a, b] = screen.getAllByRole('radio');
    await user.tab();
    expect(a).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(b).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(a).toHaveFocus();
  });

  it('skips disabled items and moves Tab to the group edge', async () => {
    const user = userEvent.setup();
    render(
      <>
        <ToggleButtonGroup aria-label="Alignment" selectionMode="multiple">
          <ToggleButtonGroupItem id="a">A</ToggleButtonGroupItem>
          <ToggleButtonGroupItem id="b" isDisabled>
            B
          </ToggleButtonGroupItem>
          <ToggleButtonGroupItem id="c">C</ToggleButtonGroupItem>
        </ToggleButtonGroup>
        <button>After</button>
      </>,
    );
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: 'C' })).toHaveFocus();
    // Tab first moves focus to the edge item so the browser's default Tab leaves the group.
    const a = screen.getByRole('button', { name: 'A' });
    a.focus();
    fireEvent.keyDown(a, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'C' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('button', { name: 'C' }), { key: 'Tab', shiftKey: true });
    expect(a).toHaveFocus();
  });

  it('supports aria-labelledby', () => {
    render(
      <>
        <span id="label">Text style</span>
        <ToggleButtonGroup aria-labelledby="label">
          <ToggleButtonGroupItem id="a">A</ToggleButtonGroupItem>
        </ToggleButtonGroup>
      </>,
    );
    expect(screen.getByRole('radiogroup', { name: 'Text style' })).toBeInTheDocument();
  });

  it('keeps the legacy (props, ref) hook signature as a plain group', () => {
    render(<LegacyToggleGroup />);
    const group = screen.getByRole('group', { name: 'Legacy' });
    expect(group).not.toHaveAttribute('aria-orientation');
    expect(screen.getByRole('button', { name: 'X' })).toHaveAttribute('aria-pressed', 'false');
    fireEvent.keyDown(screen.getByRole('button'), { key: 'ArrowRight' });
  });

  it('supports the React Aria (props, state, ref) hook signature', async () => {
    const user = userEvent.setup();
    render(<HookToggleGroup />);
    expect(screen.getByRole('toolbar', { name: 'Hooks' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'one' }));
    expect(screen.getByRole('button', { name: 'one' })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('component prop forwarding', () => {
  it('chains a ToggleButtonGroupItem onClick with its press handling', () => {
    const onClick = vi.fn();
    const onPress = vi.fn();
    render(
      <ToggleButtonGroup aria-label="Alignment">
        <ToggleButtonGroupItem id="left" onClick={onClick} onPress={onPress}>
          Left
        </ToggleButtonGroupItem>
      </ToggleButtonGroup>,
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Left' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('chains user handlers on collection components with their keyboard handling', () => {
    const onKeyDown = vi.fn();
    render(
      <ListBox aria-label="Fruit" onKeyDown={onKeyDown} selectionMode="single">
        <Option id="apple">Apple</Option>
        <Option id="pear">Pear</Option>
      </ListBox>,
    );
    const listbox = screen.getByRole('listbox');
    fireEvent.focus(listbox);
    fireEvent.keyDown(listbox, { key: 'ArrowDown' });
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });
});
