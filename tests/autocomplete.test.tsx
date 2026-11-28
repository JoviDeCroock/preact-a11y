import { fireEvent, render, screen } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'preact/hooks';
import { describe, expect, it, vi } from 'vitest';
import { useAutocomplete } from '../src';

function AutocompleteFixture({
  onAction = () => {},
  disableAutoFocusFirst,
  disableVirtualFocus,
  items = ['Apple', 'Banana', 'Cherry'],
}: {
  onAction?: (value: string) => void;
  disableAutoFocusFirst?: boolean;
  disableVirtualFocus?: boolean;
  items?: string[];
}) {
  const [inputValue, setInputValue] = useState('');
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const collectionRef = useRef<HTMLUListElement>(null);
  const { inputProps, collectionProps, filter } = useAutocomplete(
    {
      inputRef,
      collectionRef,
      filter: (text, input) => text.toLocaleLowerCase().includes(input.toLocaleLowerCase()),
      disableAutoFocusFirst,
      disableVirtualFocus,
    },
    { inputValue, focusedNodeId, setInputValue, setFocusedNodeId },
  );
  const { shouldUseVirtualFocus, disallowTypeAhead, ...domCollectionProps } = collectionProps;

  return (
    <>
      <label for="autocomplete-input">Search</label>
      <input {...inputProps} ref={inputRef} id="autocomplete-input" />
      <ul
        {...domCollectionProps}
        ref={collectionRef}
        role="listbox"
        data-virtual-focus={String(shouldUseVirtualFocus)}
        data-disallow-typeahead={String(disallowTypeAhead)}
      >
        {items
          .filter((name) => filter?.(name, { id: name }) ?? true)
          .map((name) => (
            <li
              id={`option-${name}`}
              key={name}
              role="option"
              tabIndex={disableVirtualFocus ? -1 : undefined}
              onClick={() => onAction(name)}
            >
              {name}
            </li>
          ))}
      </ul>
      <output>{focusedNodeId ?? 'none'}</output>
    </>
  );
}

describe('useAutocomplete', () => {
  it('filters, moves virtual focus, and activates the focused option', async () => {
    const onAction = vi.fn();
    const user = userEvent.setup();
    render(<AutocompleteFixture onAction={onAction} />);
    const input = screen.getByRole('combobox');

    await user.type(input, 'a');
    expect(input).toHaveAttribute('aria-activedescendant', 'option-Apple');
    expect(input).toHaveFocus();
    expect(screen.queryByRole('option', { name: 'Cherry' })).not.toBeInTheDocument();

    await user.keyboard('{ArrowDown}{Enter}');
    expect(input).toHaveAttribute('aria-activedescendant', 'option-Banana');
    expect(onAction).toHaveBeenCalledWith('Banana');
  });

  it('skips disabled options and clears virtual focus for cursor navigation', () => {
    render(<AutocompleteFixture />);
    const input = screen.getByRole('combobox');
    const banana = screen.getByRole('option', { name: 'Banana' });
    banana.setAttribute('aria-disabled', 'true');

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input).toHaveAttribute('aria-activedescendant', 'option-Cherry');

    fireEvent.keyDown(input, { key: 'ArrowLeft' });
    expect(input).not.toHaveAttribute('aria-activedescendant');
  });

  it('wires ids and default labels', () => {
    render(<AutocompleteFixture />);
    const input = screen.getByRole('combobox');
    const list = screen.getByRole('listbox', { name: 'Suggestions' });
    expect(input).toHaveAttribute('aria-controls', list.id);
    expect(input).toHaveAttribute('aria-autocomplete', 'list');
    expect(input).toHaveAttribute('autocomplete', 'off');
    expect(list).toHaveAttribute('data-virtual-focus', 'true');
    expect(list).toHaveAttribute('data-disallow-typeahead', 'true');
  });

  it('does not wrap at the ends and supports Home, End, PageUp and PageDown', () => {
    render(<AutocompleteFixture />);
    const input = screen.getByRole('combobox');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input).toHaveAttribute('aria-activedescendant', 'option-Cherry');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input).toHaveAttribute('aria-activedescendant', 'option-Cherry');
    fireEvent.keyDown(input, { key: 'Home' });
    expect(input).toHaveAttribute('aria-activedescendant', 'option-Apple');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input).toHaveAttribute('aria-activedescendant', 'option-Apple');
    fireEvent.keyDown(input, { key: 'PageDown' });
    expect(input).toHaveAttribute('aria-activedescendant', 'option-Cherry');
    fireEvent.keyDown(input, { key: 'PageUp' });
    expect(input).toHaveAttribute('aria-activedescendant', 'option-Apple');
    fireEvent.keyDown(input, { key: 'End' });
    expect(input).toHaveAttribute('aria-activedescendant', 'option-Cherry');
  });

  it('leaves Shift+Home/End and left/right arrows to the text field without a focused item', () => {
    render(<AutocompleteFixture />);
    const input = screen.getByRole('combobox');
    expect(fireEvent.keyDown(input, { key: 'Home', shiftKey: true })).toBe(true);
    expect(fireEvent.keyDown(input, { key: 'ArrowRight' })).toBe(true);
    expect(input).not.toHaveAttribute('aria-activedescendant');
  });

  it('clears virtual focus on deletion, Escape and blur, and survives untyped input events', async () => {
    const user = userEvent.setup();
    render(<AutocompleteFixture />);
    const input = screen.getByRole('combobox');
    await user.type(input, 'an');
    expect(input).toHaveAttribute('aria-activedescendant', 'option-Banana');
    await user.keyboard('{Backspace}');
    expect(input).not.toHaveAttribute('aria-activedescendant');

    await user.keyboard('{ArrowDown}');
    expect(input).toHaveAttribute('aria-activedescendant', 'option-Apple');
    await user.keyboard('{Escape}');
    expect(input).not.toHaveAttribute('aria-activedescendant');

    await user.keyboard('{ArrowDown}');
    fireEvent.blur(input);
    expect(input).not.toHaveAttribute('aria-activedescendant');

    expect(() => fireEvent.input(input, { target: { value: 'ch' } })).not.toThrow();
    expect(screen.getAllByRole('option')).toHaveLength(1);
  });

  it('can disable auto focusing the first match', async () => {
    const user = userEvent.setup();
    render(<AutocompleteFixture disableAutoFocusFirst />);
    const input = screen.getByRole('combobox');
    await user.type(input, 'a');
    expect(input).not.toHaveAttribute('aria-activedescendant');
  });

  it('drops virtual focus from an item the filter removed', async () => {
    const user = userEvent.setup();
    render(<AutocompleteFixture disableAutoFocusFirst />);
    const input = screen.getByRole('combobox');
    await user.click(input);
    await user.keyboard('{End}');
    expect(input).toHaveAttribute('aria-activedescendant', 'option-Cherry');
    await user.keyboard('b');
    expect(screen.queryByRole('option', { name: 'Cherry' })).not.toBeInTheDocument();
    expect(input).not.toHaveAttribute('aria-activedescendant');
  });

  it('keeps DOM focus in the input when pressing items and follows the hovered item', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(<AutocompleteFixture onAction={onAction} />);
    const input = screen.getByRole('combobox');
    await user.click(input);
    const banana = screen.getByRole('option', { name: 'Banana' });
    expect(fireEvent.mouseDown(banana)).toBe(false);
    fireEvent.pointerMove(banana);
    expect(input).toHaveAttribute('aria-activedescendant', 'option-Banana');
    await user.click(banana);
    expect(onAction).toHaveBeenCalledWith('Banana');
    expect(input).toHaveFocus();
  });

  it('moves real focus when virtual focus is disabled', () => {
    render(<AutocompleteFixture disableVirtualFocus />);
    const input = screen.getByRole('combobox');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input).not.toHaveAttribute('aria-activedescendant');
    expect(screen.getByRole('option', { name: 'Apple' })).toHaveFocus();
    expect(screen.getByRole('listbox')).toHaveAttribute('data-virtual-focus', 'false');
  });
});
