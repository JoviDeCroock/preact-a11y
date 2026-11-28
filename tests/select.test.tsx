import { fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Select, SelectItem } from '../src/components';
import { HiddenSelect } from '../src';

function activeOption(listbox: HTMLElement) {
  const id = listbox.getAttribute('aria-activedescendant');
  return id ? document.getElementById(id) : null;
}

function Animals(props: Partial<Parameters<typeof Select>[0]>) {
  return (
    <Select label="Animal" {...props}>
      <SelectItem id="cat">Cat</SelectItem>
      <SelectItem id="dog">Dog</SelectItem>
      <SelectItem id="kangaroo">Kangaroo</SelectItem>
    </Select>
  );
}

describe('select primitives', () => {
  it('selects an option and synchronizes the hidden form control', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    const { container } = render(
      <Select label="Animal" name="animal" onSelectionChange={onSelectionChange}>
        <SelectItem id="cat">Cat</SelectItem>
        <SelectItem id="dog">Dog</SelectItem>
      </Select>,
    );
    const trigger = screen.getByRole('button', { name: /Animal/ });

    await user.click(trigger);
    const listbox = screen.getByRole('listbox', { name: 'Animal' });
    await waitFor(() => expect(listbox).toHaveFocus());
    await user.click(screen.getByRole('option', { name: 'Dog' }));

    expect(onSelectionChange).toHaveBeenLastCalledWith('dog');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(trigger).toHaveTextContent('Dog');
    expect(container.querySelector('select')).toHaveValue('dog');
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('opens to the last option with ArrowUp and restores focus on Escape', async () => {
    const user = userEvent.setup();
    render(
      <Select label="Color">
        <SelectItem id="red">Red</SelectItem>
        <SelectItem id="blue">Blue</SelectItem>
      </Select>,
    );
    const trigger = screen.getByRole('button', { name: /Color/ });
    trigger.focus();
    await user.keyboard('{ArrowUp}');
    const listbox = screen.getByRole('listbox', { name: 'Color' });
    await waitFor(() =>
      expect(listbox).toHaveAttribute('aria-activedescendant', expect.stringContaining('blue')),
    );

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});

describe('Select', () => {
  it('wires trigger, value, label, and listbox relationships', async () => {
    const user = userEvent.setup();
    render(<Animals defaultSelectedKey="dog" />);
    const trigger = screen.getByRole('button');
    const label = screen.getByText('Animal', { selector: 'span' });
    const value = within(trigger).getByText('Dog');
    expect(trigger).toHaveAttribute('aria-haspopup', 'listbox');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveAttribute('aria-labelledby', `${value.id} ${label.id}`);
    expect(trigger).toHaveAccessibleName('Dog Animal');

    await user.click(trigger);
    const listbox = screen.getByRole('listbox');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(trigger).toHaveAttribute('aria-controls', listbox.id);
    expect(listbox).toHaveAttribute('aria-labelledby', label.id);
  });

  it('labels the trigger with aria-label when there is no visible label', () => {
    render(
      <Select aria-label="Pet">
        <SelectItem id="cat">Cat</SelectItem>
      </Select>,
    );
    expect(screen.getByRole('button')).toHaveAccessibleName('Select an option Pet');
  });

  it('focuses the trigger when the label is clicked', async () => {
    const user = userEvent.setup();
    render(<Animals />);
    await user.click(screen.getByText('Animal', { selector: 'span' }));
    expect(screen.getByRole('button')).toHaveFocus();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('opens with ArrowDown on the first option and focuses the selected option', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Animals />);
    screen.getByRole('button').focus();
    await user.keyboard('{ArrowDown}');
    let listbox = screen.getByRole('listbox');
    await waitFor(() => expect(activeOption(listbox)).toHaveTextContent('Cat'));
    unmount();

    render(<Animals defaultSelectedKey="kangaroo" />);
    screen.getByRole('button').focus();
    await user.keyboard('{ArrowDown}');
    listbox = screen.getByRole('listbox');
    await waitFor(() => expect(activeOption(listbox)).toHaveTextContent('Kangaroo'));
  });

  it('selects with the keyboard and restores focus to the trigger', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Animals onChange={onChange} />);
    const trigger = screen.getByRole('button');
    trigger.focus();
    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(screen.getByRole('listbox')).toHaveFocus());
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenLastCalledWith('dog');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(trigger).toHaveTextContent('Dog');
  });

  it('closes when Tab is pressed or the user interacts outside', async () => {
    const user = userEvent.setup();
    render(
      <>
        <Animals />
        <button>After</button>
      </>,
    );
    const trigger = screen.getByRole('button', { name: /Animal/ });
    trigger.focus();
    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(screen.getByRole('listbox')).toHaveFocus());
    await user.tab();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    await user.click(trigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'After' }));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
  });

  it('selects by typing on the closed trigger', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    render(<Animals disabledKeys={['dog']} onSelectionChange={onSelectionChange} />);
    const trigger = screen.getByRole('button');
    trigger.focus();
    await user.keyboard('k');
    expect(onSelectionChange).toHaveBeenLastCalledWith('kangaroo');
    expect(trigger).toHaveTextContent('Kangaroo');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    const spy = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 5000);
    // Disabled items are skipped.
    await user.keyboard('d');
    spy.mockRestore();
    expect(trigger).toHaveTextContent('Kangaroo');
  });

  it('cycles through matches and supports multi-character typeahead', async () => {
    const user = userEvent.setup();
    render(
      <Select label="State">
        <SelectItem id="al">Alabama</SelectItem>
        <SelectItem id="ak">Alaska</SelectItem>
        <SelectItem id="az">Arizona</SelectItem>
      </Select>,
    );
    const trigger = screen.getByRole('button');
    trigger.focus();
    await user.keyboard('ala');
    expect(trigger).toHaveTextContent('Alabama');
    await user.keyboard('s');
    expect(trigger).toHaveTextContent('Alaska');
  });

  it('changes the selection with ArrowLeft/ArrowRight on the closed trigger', async () => {
    const user = userEvent.setup();
    render(<Animals defaultSelectedKey="dog" />);
    const trigger = screen.getByRole('button');
    trigger.focus();
    await user.keyboard('{ArrowRight}');
    expect(trigger).toHaveTextContent('Kangaroo');
    await user.keyboard('{ArrowRight}');
    expect(trigger).toHaveTextContent('Kangaroo');
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(trigger).toHaveTextContent('Cat');
  });

  it('does not open or type-select when disabled', async () => {
    const user = userEvent.setup();
    const { container } = render(<Animals isDisabled name="animal" />);
    const trigger = screen.getByRole('button');
    expect(trigger).toBeDisabled();
    await user.click(trigger);
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.keyDown(trigger, { key: 'c' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(trigger).toHaveTextContent('Select an option');
    expect(container.querySelector('select')).toBeDisabled();
    await user.click(screen.getByText('Animal', { selector: 'span' }));
    expect(trigger).not.toHaveFocus();
  });

  it('supports controlled open state and onOpenChange', async () => {
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<Animals isOpen={false} onOpenChange={onOpenChange} />);
    await user.click(screen.getByRole('button'));
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    rerender(<Animals isOpen onOpenChange={onOpenChange} />);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('closes when the already selected option is chosen again', async () => {
    const user = userEvent.setup();
    render(<Animals defaultSelectedKey="dog" />);
    await user.click(screen.getByRole('button'));
    await user.click(screen.getByRole('option', { name: 'Dog' }));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByRole('button')).toHaveTextContent('Dog');

    await waitFor(() => expect(screen.getByRole('button')).toHaveFocus());
    await user.keyboard('{ArrowDown}');
    const listbox = screen.getByRole('listbox');
    await waitFor(() => expect(activeOption(listbox)).toHaveTextContent('Dog'));
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('supports controlled values', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Animals onChange={onChange} value="cat" />);
    await user.click(screen.getByRole('button'));
    await user.click(screen.getByRole('option', { name: 'Dog' }));
    expect(onChange).toHaveBeenCalledWith('dog');
    expect(screen.getByRole('button')).toHaveTextContent('Cat');
  });

  it('describes the trigger with description and error message', () => {
    render(
      <Animals description="Pick your favorite." errorMessage="Animal is required." isInvalid />,
    );
    const trigger = screen.getByRole('button');
    expect(trigger).toHaveAccessibleDescription('Pick your favorite. Animal is required.');
    expect(trigger.closest('[data-invalid]')).toBeInTheDocument();
  });

  describe('forms', () => {
    it('submits name/form/autoComplete through the hidden select and supports autofill', () => {
      const onSelectionChange = vi.fn();
      render(
        <>
          <form id="pets" />
          <Animals
            autoComplete="pet"
            defaultSelectedKey="cat"
            form="pets"
            name="animal"
            onSelectionChange={onSelectionChange}
          />
        </>,
      );
      const form = document.getElementById('pets') as HTMLFormElement;
      const select = document.querySelector('select')!;
      expect(select).toHaveAttribute('name', 'animal');
      expect(select).toHaveAttribute('form', 'pets');
      expect(select).toHaveAttribute('autocomplete', 'pet');
      expect(select).toHaveAttribute('tabindex', '-1');
      expect(select.closest('[aria-hidden="true"]')).toBeInTheDocument();
      expect(new FormData(form).get('animal')).toBe('cat');

      // Browser autofill changes the native select.
      fireEvent.change(select, { target: { value: 'kangaroo' } });
      expect(onSelectionChange).toHaveBeenLastCalledWith('kangaroo');
      expect(screen.getByRole('button')).toHaveTextContent('Kangaroo');
      expect(new FormData(form).get('animal')).toBe('kangaroo');
    });

    it('restores the default value when the form is reset', async () => {
      const user = userEvent.setup();
      render(
        <form>
          <Animals defaultSelectedKey="cat" name="animal" />
          <button type="reset">Reset</button>
        </form>,
      );
      const trigger = screen.getByRole('button', { name: /Animal/ });
      trigger.focus();
      await user.keyboard('k');
      expect(trigger).toHaveTextContent('Kangaroo');
      await user.click(screen.getByRole('button', { name: 'Reset' }));
      await waitFor(() => expect(trigger).toHaveTextContent('Cat'));
      expect(document.querySelector('select')).toHaveValue('cat');
    });

    it('blocks submission when required and focuses the trigger with native validation', async () => {
      const onSubmit = vi.fn((event: Event) => event.preventDefault());
      const user = userEvent.setup();
      render(
        <form onSubmit={onSubmit}>
          <Animals isRequired name="animal" />
          <button type="submit">Submit</button>
        </form>,
      );
      const trigger = screen.getByRole('button', { name: /Animal/ });
      const select = document.querySelector('select')!;
      expect(select).toBeRequired();
      expect(trigger).toHaveAttribute('aria-required', 'true');

      await user.click(screen.getByRole('button', { name: 'Submit' }));
      expect(onSubmit).not.toHaveBeenCalled();
      expect(trigger).toHaveFocus();
      expect(trigger.closest('[data-invalid]')).toBeInTheDocument();
      expect(trigger).toHaveAccessibleDescription(select.validationMessage || /./);

      await user.keyboard('d');
      expect(trigger.closest('[data-invalid]')).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Submit' }));
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    it('exposes required state without native blocking when validationBehavior="aria"', () => {
      render(<Animals isRequired validationBehavior="aria" />);
      expect(document.querySelector('select')).not.toBeRequired();
      expect(screen.getByRole('button')).toHaveAttribute('aria-required', 'true');
    });
  });

  describe('multiple selection', () => {
    it('keeps the listbox open and submits every selected value', async () => {
      const onChange = vi.fn();
      const user = userEvent.setup();
      render(
        <form>
          <Animals name="animals" onChange={onChange} selectionMode="multiple" />
        </form>,
      );
      const trigger = screen.getByRole('button');
      await user.click(trigger);
      const listbox = screen.getByRole('listbox');
      expect(listbox).toHaveAttribute('aria-multiselectable', 'true');
      await user.click(screen.getByRole('option', { name: 'Cat' }));
      await user.click(screen.getByRole('option', { name: 'Kangaroo' }));
      expect(listbox).toBeInTheDocument();
      expect(onChange).toHaveBeenLastCalledWith(['cat', 'kangaroo']);
      expect(trigger).toHaveTextContent('Cat, Kangaroo');

      const select = document.querySelector('select')!;
      expect(select.multiple).toBe(true);
      expect(new FormData(select.form!).getAll('animals')).toEqual(['cat', 'kangaroo']);

      // Typeahead on the trigger only applies to single selection.
      await user.keyboard('{Escape}');
      await waitFor(() => expect(trigger).toHaveFocus());
      await user.keyboard('d');
      expect(trigger).toHaveTextContent('Cat, Kangaroo');
    });
  });
});

describe('HiddenSelect', () => {
  it('renders a labelled native select with an empty option', () => {
    const onChange = vi.fn();
    render(
      <HiddenSelect
        label="Animal"
        name="animal"
        onChange={onChange}
        options={[
          { key: 'cat', label: 'Cat' },
          { key: 'dog', label: 'Dog', isDisabled: true },
        ]}
        selectedKey="cat"
      />,
    );
    const select = document.querySelector('select')!;
    expect(select).toHaveValue('cat');
    expect(select.options).toHaveLength(3);
    expect(select.options[2]).toBeDisabled();
    expect(select.closest('label')).toHaveTextContent('Animal');
    fireEvent.change(select, { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith('');
  });
});
