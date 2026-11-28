import { fireEvent, render, screen, waitFor } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ComboBox, ComboBoxItem } from '../src/components';
import { I18nProvider } from '../src';

function Animals(props: Partial<Parameters<typeof ComboBox>[0]>) {
  return (
    <ComboBox label="Animal" {...props}>
      <ComboBoxItem id="cat">Cat</ComboBoxItem>
      <ComboBoxItem id="dog">Dog</ComboBoxItem>
      <ComboBoxItem id="donkey">Donkey</ComboBoxItem>
      <ComboBoxItem id="kangaroo">Kangaroo</ComboBoxItem>
    </ComboBox>
  );
}

function active(input: HTMLElement) {
  const id = input.getAttribute('aria-activedescendant');
  return id ? document.getElementById(id) : null;
}

function options() {
  return screen.queryAllByRole('option').map((option) => option.textContent);
}

describe('combobox', () => {
  it('filters options while retaining input focus and selects the active option', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    const { container } = render(
      <ComboBox label="Animal" name="animal" onSelectionChange={onSelectionChange}>
        <ComboBoxItem id="cat">Cat</ComboBoxItem>
        <ComboBoxItem id="dog">Dog</ComboBoxItem>
      </ComboBox>,
    );
    const input = screen.getByRole('combobox', { name: 'Animal' });

    await user.type(input, 'do');
    expect(input).toHaveFocus();
    expect(screen.getByRole('option', { name: 'Dog' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Cat' })).not.toBeInTheDocument();
    expect(input).toHaveAttribute('aria-activedescendant', expect.stringContaining('dog'));

    await user.keyboard('{Enter}');
    expect(input).toHaveValue('Dog');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onSelectionChange).toHaveBeenLastCalledWith('dog');
    expect(container.querySelector('input[type="hidden"]')).toHaveValue('dog');
  });

  it('opens with arrows, skips disabled options, and closes with Escape', async () => {
    const user = userEvent.setup();
    render(
      <ComboBox label="City">
        <ComboBoxItem id="antwerp" isDisabled>
          Antwerp
        </ComboBoxItem>
        <ComboBoxItem id="brussels">Brussels</ComboBoxItem>
        <ComboBoxItem id="ghent">Ghent</ComboBoxItem>
      </ComboBox>,
    );
    const input = screen.getByRole('combobox', { name: 'City' });
    input.focus();
    await user.keyboard('{ArrowDown}');
    expect(input).toHaveAttribute('aria-activedescendant', expect.stringContaining('brussels'));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(input).toHaveFocus();
  });
});

describe('ComboBox', () => {
  it('wires input, button, and listbox semantics', async () => {
    const user = userEvent.setup();
    render(<Animals />);
    const input = screen.getByRole('combobox');
    const button = screen.getByRole('button');
    const label = screen.getByText('Animal');
    expect(input).toHaveAttribute('aria-autocomplete', 'list');
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(input).toHaveAttribute('autocomplete', 'off');
    expect(input).toHaveAttribute('autocorrect', 'off');
    expect(input).not.toHaveAttribute('aria-controls');
    expect(input).toHaveAttribute('aria-labelledby', label.id);
    expect(button).toHaveAccessibleName('Show suggestions Animal');
    expect(button).toHaveAttribute('tabindex', '-1');
    expect(button).toHaveAttribute('aria-haspopup', 'listbox');

    await user.click(button);
    const listbox = screen.getByRole('listbox');
    expect(listbox).toHaveAccessibleName('Suggestions Animal');
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(input).toHaveAttribute('aria-controls', listbox.id);
    expect(button).toHaveAttribute('aria-expanded', 'true');
  });

  it('localizes the button and listbox labels', async () => {
    const user = userEvent.setup();
    render(
      <I18nProvider locale="de-DE">
        <Animals />
      </I18nProvider>,
    );
    expect(screen.getByRole('button')).toHaveAccessibleName('Empfehlungen anzeigen Animal');
    await user.click(screen.getByRole('button'));
    expect(screen.getByRole('listbox')).toHaveAccessibleName('Empfehlungen Animal');
  });

  it('closes when no option matches and reopens when one does', async () => {
    const user = userEvent.setup();
    render(<Animals />);
    const input = screen.getByRole('combobox');
    await user.type(input, 'd');
    expect(options()).toEqual(['Dog', 'Donkey']);
    await user.type(input, 'x');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await user.keyboard('{Backspace}');
    expect(options()).toEqual(['Dog', 'Donkey']);
  });

  it('keeps the listbox open with an empty state when allowsEmptyCollection is set', async () => {
    const user = userEvent.setup();
    render(<Animals allowsEmptyCollection renderEmptyState={() => 'No animals'} />);
    await user.type(screen.getByRole('combobox'), 'zebra');
    expect(screen.getByRole('listbox')).toHaveTextContent('No animals');
  });

  it('supports menuTrigger="focus" and menuTrigger="manual"', async () => {
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    const { unmount } = render(<Animals menuTrigger="focus" onOpenChange={onOpenChange} />);
    await user.click(screen.getByRole('combobox'));
    expect(options()).toHaveLength(4);
    expect(onOpenChange).toHaveBeenLastCalledWith(true, 'focus');
    unmount();

    render(<Animals menuTrigger="manual" />);
    const input = screen.getByRole('combobox');
    await user.type(input, 'd');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await user.keyboard('{ArrowDown}');
    expect(options()).toEqual(['Cat', 'Dog', 'Donkey', 'Kangaroo']);
  });

  it('opens with ArrowUp focusing the last option, without wrapping by default', async () => {
    const user = userEvent.setup();
    render(<Animals />);
    const input = screen.getByRole('combobox');
    input.focus();
    await user.keyboard('{ArrowUp}');
    expect(active(input)).toHaveTextContent('Kangaroo');
    await user.keyboard('{ArrowDown}');
    expect(active(input)).toHaveTextContent('Kangaroo');
    await user.keyboard('{Home}');
    expect(active(input)).toHaveTextContent('Cat');
    await user.keyboard('{ArrowUp}');
    expect(active(input)).toHaveTextContent('Cat');
    await user.keyboard('{End}');
    expect(active(input)).toHaveTextContent('Kangaroo');
  });

  it('wraps with shouldFocusWrap', async () => {
    const user = userEvent.setup();
    render(<Animals shouldFocusWrap />);
    const input = screen.getByRole('combobox');
    input.focus();
    await user.keyboard('{ArrowUp}{ArrowDown}');
    expect(active(input)).toHaveTextContent('Cat');
  });

  it('focuses the selected option when opened', async () => {
    const user = userEvent.setup();
    render(<Animals defaultSelectedKey="donkey" />);
    const input = screen.getByRole('combobox');
    expect(input).toHaveValue('Donkey');
    input.focus();
    await user.keyboard('{ArrowDown}');
    expect(options()).toHaveLength(4);
    expect(active(input)).toHaveTextContent('Donkey');
    expect(screen.getByRole('option', { name: 'Donkey' })).toHaveAttribute('aria-selected', 'true');
  });

  it('opens all options from the button while keeping focus in the input', async () => {
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    render(<Animals defaultInputValue="do" onOpenChange={onOpenChange} />);
    const input = screen.getByRole('combobox');
    const button = screen.getByRole('button');
    await user.click(button);
    expect(input).toHaveFocus();
    expect(options()).toHaveLength(4);
    expect(input).not.toHaveAttribute('aria-activedescendant');
    expect(onOpenChange).toHaveBeenLastCalledWith(true, 'manual');

    // Typing filters again.
    await user.type(input, 'n');
    expect(options()).toEqual(['Donkey']);

    await user.click(button);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onOpenChange).toHaveBeenLastCalledWith(false, undefined);
  });

  it('selects an option with the pointer', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    render(<Animals onSelectionChange={onSelectionChange} />);
    const input = screen.getByRole('combobox');
    await user.click(screen.getByRole('button'));
    const kangaroo = screen.getByRole('option', { name: 'Kangaroo' });
    await user.hover(kangaroo);
    expect(active(input)).toBe(kangaroo);
    await user.click(kangaroo);
    expect(onSelectionChange).toHaveBeenLastCalledWith('kangaroo');
    expect(input).toHaveValue('Kangaroo');
    expect(input).toHaveFocus();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('does not select disabled options', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    render(<Animals disabledKeys={['dog']} onSelectionChange={onSelectionChange} />);
    const input = screen.getByRole('combobox');
    await user.type(input, 'do');
    const dog = screen.getByRole('option', { name: 'Dog' });
    expect(dog).toHaveAttribute('aria-disabled', 'true');
    expect(active(input)).toHaveTextContent('Donkey');
    await user.click(dog);
    expect(onSelectionChange).not.toHaveBeenCalled();
  });

  it('commits the focused option with Tab', async () => {
    const user = userEvent.setup();
    render(<Animals />);
    const input = screen.getByRole('combobox');
    await user.type(input, 'kan');
    await user.tab();
    expect(input).toHaveValue('Kangaroo');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('clears virtual focus with ArrowLeft and ArrowRight', async () => {
    const user = userEvent.setup();
    render(<Animals />);
    const input = screen.getByRole('combobox');
    await user.type(input, 'd');
    expect(active(input)).toHaveTextContent('Dog');
    await user.keyboard('{ArrowLeft}');
    expect(input).not.toHaveAttribute('aria-activedescendant');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  describe('Escape', () => {
    it('reverts the text to the selected option', async () => {
      const user = userEvent.setup();
      render(<Animals defaultSelectedKey="cat" />);
      const input = screen.getByRole('combobox');
      await user.clear(input);
      await user.type(input, 'do');
      expect(screen.getByRole('listbox')).toBeInTheDocument();
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      expect(input).toHaveValue('');
    });

    it('restores the selected text after typing without clearing', async () => {
      const user = userEvent.setup();
      render(<Animals defaultSelectedKey="cat" />);
      const input = screen.getByRole('combobox');
      await user.type(input, 's');
      expect(input).toHaveValue('Cats');
      await user.keyboard('{Escape}');
      expect(input).toHaveValue('Cat');
    });

    it('clears unmatched text when closed and only stops propagation while clearing', async () => {
      const onParentKeyDown = vi.fn();
      const user = userEvent.setup();
      render(
        <div onKeyDown={(event) => onParentKeyDown(event.key)}>
          <Animals menuTrigger="manual" />
        </div>,
      );
      const input = screen.getByRole('combobox');
      await user.type(input, 'zzz');
      await user.keyboard('{Escape}');
      expect(input).toHaveValue('');
      expect(onParentKeyDown).not.toHaveBeenCalledWith('Escape');
      await user.keyboard('{Escape}');
      expect(onParentKeyDown).toHaveBeenCalledWith('Escape');
    });
  });

  describe('blur', () => {
    it('reverts unmatched text to the selected option', async () => {
      const user = userEvent.setup();
      render(
        <>
          <Animals defaultSelectedKey="dog" />
          <button>Next</button>
        </>,
      );
      const input = screen.getByRole('combobox');
      await user.type(input, 'gy');
      await user.click(screen.getByRole('button', { name: 'Next' }));
      expect(input).toHaveValue('Dog');
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });

    it('keeps custom text and clears the selection with allowsCustomValue', async () => {
      const onSelectionChange = vi.fn();
      const user = userEvent.setup();
      render(
        <form>
          <Animals
            allowsCustomValue
            defaultSelectedKey="dog"
            name="animal"
            onSelectionChange={onSelectionChange}
          />
          <button type="button">Next</button>
        </form>,
      );
      const input = screen.getByRole('combobox');
      await user.type(input, 'gy');
      // Custom values do not auto-focus the first match.
      expect(input).not.toHaveAttribute('aria-activedescendant');
      await user.click(screen.getByRole('button', { name: 'Next' }));
      expect(input).toHaveValue('Doggy');
      expect(onSelectionChange).toHaveBeenLastCalledWith(null);
      expect(new FormData(input.closest('form')!).get('animal')).toBe('Doggy');
    });

    it('does not commit when focus moves to the button', async () => {
      const user = userEvent.setup();
      render(<Animals />);
      const input = screen.getByRole('combobox');
      await user.type(input, 'ka');
      await user.click(screen.getByRole('button'));
      expect(input).toHaveValue('ka');
      expect(input).toHaveFocus();
    });
  });

  it('clears the selection when the input is cleared', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    render(<Animals defaultSelectedKey="cat" onSelectionChange={onSelectionChange} />);
    await user.clear(screen.getByRole('combobox'));
    expect(onSelectionChange).toHaveBeenLastCalledWith(null);
  });

  it('notifies again when the selected option is re-selected', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    render(<Animals defaultSelectedKey="cat" onSelectionChange={onSelectionChange} />);
    const input = screen.getByRole('combobox');
    input.focus();
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onSelectionChange).toHaveBeenCalledWith('cat');
    expect(input).toHaveValue('Cat');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('updates the text when a controlled selection changes', () => {
    const { rerender } = render(<Animals selectedKey="cat" />);
    const input = screen.getByRole('combobox');
    expect(input).toHaveValue('Cat');
    rerender(<Animals selectedKey="kangaroo" />);
    expect(input).toHaveValue('Kangaroo');
  });

  it('supports controlled input values', async () => {
    const onInputChange = vi.fn();
    const user = userEvent.setup();
    render(<Animals inputValue="Ca" onInputChange={onInputChange} />);
    const input = screen.getByRole('combobox');
    await user.type(input, 't');
    expect(onInputChange).toHaveBeenLastCalledWith('Cat');
    expect(input).toHaveValue('Ca');
  });

  it('does not open when read-only or disabled', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Animals defaultSelectedKey="cat" isReadOnly />);
    const input = screen.getByRole('combobox');
    expect(input).toHaveAttribute('readonly');
    expect(screen.getByRole('button')).toBeDisabled();
    input.focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    unmount();

    render(<Animals isDisabled />);
    expect(screen.getByRole('combobox')).toBeDisabled();
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('closes when interacting outside', async () => {
    const user = userEvent.setup();
    render(
      <>
        <Animals />
        <p>Outside</p>
      </>,
    );
    await user.click(screen.getByRole('button'));
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    await user.click(screen.getByText('Outside'));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('announces the number of available options', async () => {
    const user = userEvent.setup();
    render(<Animals />);
    await user.type(screen.getByRole('combobox'), 'd');
    const region = document.querySelector('[data-preact-a11y-live-announcer]')!;
    await waitFor(() => expect(region).toHaveTextContent('2 options available.'));
    await user.type(screen.getByRole('combobox'), 'on');
    await waitFor(() => expect(region.lastElementChild).toHaveTextContent('1 option available.'));
    expect(region).toHaveAttribute('aria-live', 'assertive');
  });

  it('describes the input with description and error message', () => {
    render(<Animals description="Choose one." errorMessage="Pick an animal." isInvalid />);
    const input = screen.getByRole('combobox');
    expect(input).toHaveAccessibleDescription('Choose one. Pick an animal.');
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  describe('forms', () => {
    it('submits the key by default and the text with formValue="text"', async () => {
      const user = userEvent.setup();
      const { unmount } = render(
        <form>
          <Animals defaultSelectedKey="dog" name="animal" />
        </form>,
      );
      let form = screen.getByRole('combobox').closest('form')!;
      expect(new FormData(form).get('animal')).toBe('dog');
      unmount();

      render(
        <form>
          <Animals defaultSelectedKey="dog" formValue="text" name="animal" />
        </form>,
      );
      form = screen.getByRole('combobox').closest('form')!;
      expect(new FormData(form).get('animal')).toBe('Dog');
      await user.click(screen.getByRole('button'));
      await user.click(screen.getByRole('option', { name: 'Cat' }));
      expect(new FormData(form).get('animal')).toBe('Cat');
    });

    it('associates with a form by id', () => {
      render(
        <>
          <form id="pets" />
          <Animals defaultSelectedKey="cat" form="pets" name="animal" />
        </>,
      );
      const form = document.getElementById('pets') as HTMLFormElement;
      expect(new FormData(form).get('animal')).toBe('cat');
    });

    it('restores defaults on form reset', async () => {
      const user = userEvent.setup();
      render(
        <form>
          <Animals defaultSelectedKey="cat" name="animal" />
          <button type="reset">Reset</button>
        </form>,
      );
      const input = screen.getByRole('combobox');
      await user.click(screen.getByRole('button', { name: /Show suggestions/ }));
      await user.click(screen.getByRole('option', { name: 'Dog' }));
      expect(input).toHaveValue('Dog');
      await user.click(screen.getByRole('button', { name: 'Reset' }));
      await waitFor(() => expect(input).toHaveValue('Cat'));
      expect(new FormData(input.closest('form')!).get('animal')).toBe('cat');
    });

    it('uses native required validation by default', async () => {
      const onSubmit = vi.fn((event: Event) => event.preventDefault());
      const user = userEvent.setup();
      render(
        <form onSubmit={onSubmit}>
          <Animals isRequired name="animal" />
          <button type="submit">Submit</button>
        </form>,
      );
      const input = screen.getByRole('combobox');
      expect(input).toBeRequired();
      await user.click(screen.getByRole('button', { name: 'Submit' }));
      expect(onSubmit).not.toHaveBeenCalled();
      expect(input).toHaveAttribute('aria-invalid', 'true');
      fireEvent.invalid(input);
      expect(input.closest('[data-invalid]')).toBeInTheDocument();

      await user.type(input, 'kan');
      await user.keyboard('{Enter}');
      expect(input).not.toHaveAttribute('aria-invalid');
    });

    it('uses aria-required with validationBehavior="aria"', () => {
      render(<Animals isRequired validationBehavior="aria" />);
      const input = screen.getByRole('combobox');
      expect(input).not.toHaveAttribute('required');
      expect(input).toHaveAttribute('aria-required', 'true');
    });
  });
});
