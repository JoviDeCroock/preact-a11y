import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { useState } from 'preact/hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../src';
import { ListBox, Option, type ListBoxProps } from '../src/components';
// TODO: import from '../src/components' once ListBoxItem/ListBoxSection are exported there.
import { ListBoxItem, ListBoxSection } from '../src/components/ListBox';

function active(listbox: HTMLElement) {
  const id = listbox.getAttribute('aria-activedescendant');
  return id ? document.getElementById(id)?.textContent : undefined;
}

function selectedNames() {
  return screen
    .queryAllByRole('option')
    .filter((option) => option.getAttribute('aria-selected') === 'true')
    .map((option) => option.textContent);
}

function Animals(props: Partial<ListBoxProps> & { extra?: boolean }) {
  const { extra, ...listProps } = props;
  return (
    <ListBox aria-label="Animals" {...listProps}>
      <Option id="cat">Cat</Option>
      <Option id="dog">Dog</Option>
      <Option id="kangaroo">Kangaroo</Option>
      {extra && <Option id="koala">Koala</Option>}
    </ListBox>
  );
}

async function focusList(user: ReturnType<typeof userEvent.setup>) {
  await user.tab();
  const listbox = screen.getByRole('listbox');
  expect(listbox).toHaveFocus();
  return listbox;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('listbox', () => {
  it('navigates enabled options and selects with the keyboard', async () => {
    const onSelectionChange = vi.fn();
    const user = userEvent.setup();
    render(
      <ListBox aria-label="Cities" onSelectionChange={onSelectionChange}>
        <Option id="antwerp">Antwerp</Option>
        <Option id="brussels" isDisabled>
          Brussels
        </Option>
        <Option id="ghent">Ghent</Option>
      </ListBox>,
    );

    const listbox = screen.getByRole('listbox', { name: 'Cities' });
    listbox.focus();
    await waitFor(() =>
      expect(listbox).toHaveAttribute('aria-activedescendant', expect.stringContaining('antwerp')),
    );

    await user.keyboard('{ArrowDown}{Enter}');
    expect(screen.getByRole('option', { name: 'Ghent' })).toHaveAttribute('aria-selected', 'true');
    expect(onSelectionChange.mock.calls.at(-1)?.[0]).toEqual(new Set(['ghent']));

    await user.keyboard('a');
    expect(listbox).toHaveAttribute('aria-activedescendant', expect.stringContaining('antwerp'));
  });

  it('toggles multiple selections by pointer', async () => {
    const user = userEvent.setup();
    render(
      <ListBox aria-label="Toppings" selectionMode="multiple">
        <Option id="cheese">Cheese</Option>
        <Option id="mushrooms">Mushrooms</Option>
      </ListBox>,
    );

    const cheese = screen.getByRole('option', { name: 'Cheese' });
    const mushrooms = screen.getByRole('option', { name: 'Mushrooms' });
    await user.click(cheese);
    await user.click(mushrooms);
    expect(cheese).toHaveAttribute('aria-selected', 'true');
    expect(mushrooms).toHaveAttribute('aria-selected', 'true');
    await user.click(cheese);
    expect(cheese).toHaveAttribute('aria-selected', 'false');
  });

  describe('ARIA', () => {
    it('omits aria-selected and aria-multiselectable without selection', () => {
      render(<Animals selectionMode="none" />);
      const listbox = screen.getByRole('listbox');
      expect(listbox).not.toHaveAttribute('aria-multiselectable');
      expect(listbox).toHaveAttribute('aria-orientation', 'vertical');
      for (const option of screen.getAllByRole('option')) {
        expect(option).not.toHaveAttribute('aria-selected');
      }
    });

    it('forwards the id and reports re-selection when empty selection is disallowed', async () => {
      const user = userEvent.setup();
      const onSelectionChange = vi.fn();
      render(
        <Animals
          defaultSelectedKeys={['cat']}
          disallowEmptySelection
          id="animals"
          onSelectionChange={onSelectionChange}
        />,
      );
      expect(screen.getByRole('listbox')).toHaveAttribute('id', 'animals');
      await user.click(screen.getByRole('option', { name: 'Cat' }));
      expect(onSelectionChange).toHaveBeenCalledWith(new Set(['cat']));
      expect(selectedNames()).toEqual(['Cat']);
    });

    it('marks multiselectable listboxes and selected options', () => {
      render(<Animals defaultSelectedKeys={['dog']} selectionMode="multiple" />);
      expect(screen.getByRole('listbox')).toHaveAttribute('aria-multiselectable', 'true');
      expect(screen.getByRole('option', { name: 'Dog' })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('option', { name: 'Dog' })).toHaveAttribute('data-selected', 'true');
      expect(screen.getByRole('option', { name: 'Cat' })).toHaveAttribute('aria-selected', 'false');
    });

    it('exposes disabled options and disabled listboxes', async () => {
      const user = userEvent.setup();
      const onSelectionChange = vi.fn();
      render(<Animals disabledKeys={['dog']} onSelectionChange={onSelectionChange} />);
      const dog = screen.getByRole('option', { name: 'Dog' });
      expect(dog).toHaveAttribute('aria-disabled', 'true');
      expect(dog).toHaveAttribute('data-disabled', 'true');
      await user.click(dog);
      expect(onSelectionChange).not.toHaveBeenCalled();
    });

    it('supports the ListBoxItem alias, sections and empty states', () => {
      const { rerender } = render(
        <ListBox aria-label="Places">
          <ListBoxSection heading="Belgium">
            <ListBoxItem id="ghent">Ghent</ListBoxItem>
          </ListBoxSection>
          <ListBoxSection aria-label="Elsewhere">
            <ListBoxItem id="paris">Paris</ListBoxItem>
          </ListBoxSection>
        </ListBox>,
      );
      const belgium = screen.getByRole('group', { name: 'Belgium' });
      expect(within(belgium).getByRole('option', { name: 'Ghent' })).toBeInTheDocument();
      expect(screen.getByRole('group', { name: 'Elsewhere' })).toBeInTheDocument();
      expect(screen.getByText('Belgium')).toHaveAttribute('role', 'presentation');

      rerender(
        <ListBox aria-label="Places" renderEmptyState={() => 'Nothing here'}>
          {[]}
        </ListBox>,
      );
      expect(screen.getByRole('listbox')).toHaveAttribute('data-empty', 'true');
      expect(screen.getByText('Nothing here')).toBeInTheDocument();
    });
  });

  describe('keyboard navigation', () => {
    it('supports Home, End, PageUp and PageDown', async () => {
      const user = userEvent.setup();
      render(<Animals extra />);
      const listbox = await focusList(user);
      expect(active(listbox)).toBe('Cat');
      await user.keyboard('{End}');
      expect(active(listbox)).toBe('Koala');
      await user.keyboard('{Home}');
      expect(active(listbox)).toBe('Cat');
      await user.keyboard('{PageDown}');
      expect(active(listbox)).toBe('Koala');
      await user.keyboard('{PageUp}');
      expect(active(listbox)).toBe('Cat');
    });

    it('stops at the ends unless focus wrapping is enabled', async () => {
      const user = userEvent.setup();
      const { unmount } = render(<Animals />);
      let listbox = await focusList(user);
      await user.keyboard('{ArrowUp}');
      expect(active(listbox)).toBe('Cat');
      await user.keyboard('{End}{ArrowDown}');
      expect(active(listbox)).toBe('Kangaroo');
      unmount();

      render(<Animals shouldFocusWrap />);
      listbox = await focusList(user);
      await user.keyboard('{ArrowUp}');
      expect(active(listbox)).toBe('Kangaroo');
      await user.keyboard('{ArrowDown}');
      expect(active(listbox)).toBe('Cat');
    });

    it('navigates horizontally, reversing the arrows in RTL', async () => {
      const user = userEvent.setup();
      const { unmount } = render(<Animals orientation="horizontal" />);
      let listbox = await focusList(user);
      expect(listbox).toHaveAttribute('aria-orientation', 'horizontal');
      await user.keyboard('{ArrowRight}');
      expect(active(listbox)).toBe('Dog');
      await user.keyboard('{ArrowLeft}');
      expect(active(listbox)).toBe('Cat');
      unmount();

      render(
        <I18nProvider locale="he-IL">
          <Animals orientation="horizontal" />
        </I18nProvider>,
      );
      listbox = await focusList(user);
      await user.keyboard('{ArrowLeft}');
      expect(active(listbox)).toBe('Dog');
      await user.keyboard('{ArrowRight}');
      expect(active(listbox)).toBe('Cat');
    });

    it('ignores left and right arrows in a vertical stack', async () => {
      const user = userEvent.setup();
      render(<Animals />);
      const listbox = await focusList(user);
      await user.keyboard('{ArrowRight}{ArrowLeft}');
      expect(active(listbox)).toBe('Cat');
    });

    it('navigates a grid layout spatially', async () => {
      const user = userEvent.setup();
      render(
        <ListBox aria-label="Grid" layout="grid">
          {['A', 'B', 'C', 'D'].map((name) => (
            <Option id={name} key={name}>
              {name}
            </Option>
          ))}
        </ListBox>,
      );
      // Two columns: A B / C D
      const positions: Record<string, [number, number]> = {
        A: [0, 0],
        B: [100, 0],
        C: [0, 50],
        D: [100, 50],
      };
      for (const option of screen.getAllByRole('option')) {
        const [x, y] = positions[option.textContent!]!;
        option.getBoundingClientRect = () =>
          ({
            x,
            y,
            left: x,
            top: y,
            width: 100,
            height: 50,
            right: x + 100,
            bottom: y + 50,
          }) as DOMRect;
      }
      const listbox = await focusList(user);
      await user.keyboard('{ArrowDown}');
      expect(active(listbox)).toBe('C');
      await user.keyboard('{ArrowRight}');
      expect(active(listbox)).toBe('D');
      await user.keyboard('{ArrowUp}');
      expect(active(listbox)).toBe('B');
      await user.keyboard('{ArrowLeft}');
      expect(active(listbox)).toBe('A');
    });

    it('focuses the last item when tabbing backward into the list', () => {
      render(
        <>
          <Animals />
          <button>After</button>
        </>,
      );
      const listbox = screen.getByRole('listbox');
      fireEvent.focus(listbox, { relatedTarget: screen.getByRole('button') });
      expect(active(listbox)).toBe('Kangaroo');
    });

    it('focuses the first selected item on focus', async () => {
      const user = userEvent.setup();
      render(<Animals defaultSelectedKeys={['dog']} />);
      const listbox = await focusList(user);
      expect(active(listbox)).toBe('Dog');
    });

    it('supports autoFocus first and last', async () => {
      const { unmount } = render(<Animals autoFocus="last" />);
      let listbox = screen.getByRole('listbox');
      await waitFor(() => expect(listbox).toHaveFocus());
      expect(active(listbox)).toBe('Kangaroo');
      unmount();
      render(<Animals autoFocus />);
      listbox = screen.getByRole('listbox');
      await waitFor(() => expect(listbox).toHaveFocus());
      expect(active(listbox)).toBe('Cat');
    });

    it('moves focus to a neighbor when the focused option is removed', async () => {
      const user = userEvent.setup();
      function Removable() {
        const [items, setItems] = useState(['Cat', 'Dog', 'Kangaroo']);
        return (
          <>
            <button onClick={() => setItems((list) => list.filter((item) => item !== 'Dog'))}>
              Remove dog
            </button>
            <button onClick={() => setItems([])}>Clear</button>
            <ListBox aria-label="Animals">
              {items.map((item) => (
                <Option id={item} key={item}>
                  {item}
                </Option>
              ))}
            </ListBox>
          </>
        );
      }
      render(<Removable />);
      const listbox = screen.getByRole('listbox');
      listbox.focus();
      await user.keyboard('{ArrowDown}');
      expect(active(listbox)).toBe('Dog');
      fireEvent.click(screen.getByRole('button', { name: 'Remove dog' }));
      await waitFor(() => expect(active(listbox)).toBe('Kangaroo'));
      fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
      await waitFor(() => expect(listbox).not.toHaveAttribute('aria-activedescendant'));
    });
  });

  describe('typeahead', () => {
    it('matches by prefix, cycles on repeated characters, and resets after a timeout', () => {
      vi.useFakeTimers();
      render(
        <ListBox aria-label="Names">
          <Option id="1">Bob</Option>
          <Option id="2">Barbara</Option>
          <Option id="3">Brad</Option>
          <Option id="4" textValue="Zed">
            <strong>Mystery</strong>
          </Option>
        </ListBox>,
      );
      const listbox = screen.getByRole('listbox');
      act(() => listbox.focus());
      const type = (key: string) => fireEvent.keyDown(listbox, { key });
      type('b');
      expect(active(listbox)).toBe('Barbara');
      type('b');
      expect(active(listbox)).toBe('Brad');
      type('b');
      expect(active(listbox)).toBe('Bob');
      act(() => {
        vi.advanceTimersByTime(1100);
      });
      type('b');
      type('r');
      expect(active(listbox)).toBe('Brad');
      act(() => {
        vi.advanceTimersByTime(1100);
      });
      type('z');
      expect(active(listbox)).toBe('Mystery');
    });

    it('treats Space as part of an in-progress search instead of selecting', () => {
      const onSelectionChange = vi.fn();
      render(
        <ListBox aria-label="Names" onSelectionChange={onSelectionChange}>
          <Option id="1">New York</Option>
          <Option id="2">New Zealand</Option>
        </ListBox>,
      );
      const listbox = screen.getByRole('listbox');
      act(() => listbox.focus());
      for (const key of ['n', 'e', 'w', ' ', 'z']) fireEvent.keyDown(listbox, { key });
      expect(active(listbox)).toBe('New Zealand');
      expect(onSelectionChange).not.toHaveBeenCalled();
    });
  });

  describe('selection', () => {
    it('extends the selection with Shift+Arrow and Shift+click', async () => {
      const onSelectionChange = vi.fn();
      const user = userEvent.setup();
      render(<Animals extra onSelectionChange={onSelectionChange} selectionMode="multiple" />);
      await focusList(user);
      await user.keyboard(' ');
      await user.keyboard('{Shift>}{ArrowDown}{ArrowDown}{/Shift}');
      expect(selectedNames()).toEqual(['Cat', 'Dog', 'Kangaroo']);
      await user.keyboard('{Shift>}{ArrowUp}{/Shift}');
      expect(selectedNames()).toEqual(['Cat', 'Dog']);

      await user.click(screen.getByRole('option', { name: 'Koala' }));
      expect(selectedNames()).toEqual(['Cat', 'Dog', 'Koala']);
      await user.keyboard('{Shift>}');
      await user.click(screen.getByRole('option', { name: 'Dog' }));
      await user.keyboard('{/Shift}');
      expect(selectedNames()).toEqual(['Cat', 'Dog', 'Kangaroo', 'Koala']);
      expect(onSelectionChange).toHaveBeenLastCalledWith(
        new Set(['cat', 'dog', 'kangaroo', 'koala']),
      );
    });

    it('extends to the first or last item with Ctrl+Shift+Home/End', async () => {
      const user = userEvent.setup();
      render(<Animals extra selectionMode="multiple" />);
      await focusList(user);
      await user.keyboard('{ArrowDown} ');
      await user.keyboard('{Control>}{Shift>}{End}{/Shift}{/Control}');
      expect(selectedNames()).toEqual(['Dog', 'Kangaroo', 'Koala']);
    });

    it('selects all with Ctrl+A, skipping disabled options, and clears with Escape', async () => {
      const user = userEvent.setup();
      render(<Animals disabledKeys={['dog']} selectionMode="multiple" />);
      await focusList(user);
      await user.keyboard('{Control>}a{/Control}');
      expect(selectedNames()).toEqual(['Cat', 'Kangaroo']);
      await user.keyboard('{Escape}');
      expect(selectedNames()).toEqual([]);
    });

    it('does not select all in single selection mode', async () => {
      const user = userEvent.setup();
      render(<Animals />);
      await focusList(user);
      await user.keyboard('{Control>}a{/Control}');
      expect(selectedNames()).toEqual([]);
    });

    it('respects escapeKeyBehavior="none" and disallowEmptySelection', async () => {
      const user = userEvent.setup();
      const onKeyDown = vi.fn();
      const { unmount } = render(
        <div onKeyDown={(event) => onKeyDown(event.key)}>
          <Animals
            defaultSelectedKeys={['cat']}
            escapeKeyBehavior="none"
            selectionMode="multiple"
          />
        </div>,
      );
      await focusList(user);
      await user.keyboard('{Escape}');
      expect(selectedNames()).toEqual(['Cat']);
      expect(onKeyDown).toHaveBeenCalledWith('Escape');
      unmount();

      render(
        <Animals defaultSelectedKeys={['cat']} disallowEmptySelection selectionMode="multiple" />,
      );
      await focusList(user);
      await user.keyboard('{Escape}');
      expect(selectedNames()).toEqual(['Cat']);
      await user.keyboard(' ');
      expect(selectedNames()).toEqual(['Cat']);
    });

    it('stops Escape from propagating only when it clears a selection', async () => {
      const user = userEvent.setup();
      const onKeyDown = vi.fn();
      render(
        <div onKeyDown={(event) => onKeyDown(event.key)}>
          <Animals defaultSelectedKeys={['cat']} selectionMode="multiple" />
        </div>,
      );
      await focusList(user);
      await user.keyboard('{Escape}');
      expect(onKeyDown).not.toHaveBeenCalled();
      await user.keyboard('{Escape}');
      expect(onKeyDown).toHaveBeenCalledWith('Escape');
    });

    it('deselects the selected option in single mode unless empty selection is disallowed', async () => {
      const user = userEvent.setup();
      const { unmount } = render(<Animals defaultSelectedKeys={['cat']} />);
      await user.click(screen.getByRole('option', { name: 'Cat' }));
      expect(selectedNames()).toEqual([]);
      await user.click(screen.getByRole('option', { name: 'Dog' }));
      await user.click(screen.getByRole('option', { name: 'Kangaroo' }));
      expect(selectedNames()).toEqual(['Kangaroo']);
      unmount();

      render(<Animals defaultSelectedKeys={['cat']} disallowEmptySelection />);
      await user.click(screen.getByRole('option', { name: 'Cat' }));
      expect(selectedNames()).toEqual(['Cat']);
    });

    it('supports controlled selection', async () => {
      const user = userEvent.setup();
      const onSelectionChange = vi.fn();
      render(
        <Animals
          onSelectionChange={onSelectionChange}
          selectedKeys={['dog']}
          selectionMode="multiple"
        />,
      );
      await user.click(screen.getByRole('option', { name: 'Cat' }));
      expect(onSelectionChange).toHaveBeenCalledWith(new Set(['dog', 'cat']));
      expect(selectedNames()).toEqual(['Dog']);
    });

    describe('selectionBehavior="replace"', () => {
      it('selection follows focus, Ctrl+Arrow moves focus only, and Ctrl+Space toggles', async () => {
        const user = userEvent.setup();
        render(<Animals extra selectionBehavior="replace" selectionMode="multiple" />);
        const listbox = await focusList(user);
        expect(selectedNames()).toEqual(['Cat']);
        await user.keyboard('{ArrowDown}');
        expect(selectedNames()).toEqual(['Dog']);
        await user.keyboard('{Control>}{ArrowDown}{/Control}');
        expect(active(listbox)).toBe('Kangaroo');
        expect(selectedNames()).toEqual(['Dog']);
        await user.keyboard('{Control>} {/Control}');
        expect(selectedNames()).toEqual(['Dog', 'Kangaroo']);
        await user.keyboard('{Shift>}{ArrowDown}{/Shift}');
        expect(selectedNames()).toEqual(['Dog', 'Kangaroo', 'Koala']);
      });

      it('replaces on click and toggles with Ctrl/Cmd+click', async () => {
        const user = userEvent.setup();
        render(<Animals selectionBehavior="replace" selectionMode="multiple" />);
        await user.click(screen.getByRole('option', { name: 'Cat' }));
        await user.click(screen.getByRole('option', { name: 'Dog' }));
        expect(selectedNames()).toEqual(['Dog']);
        await user.keyboard('{Control>}');
        await user.click(screen.getByRole('option', { name: 'Kangaroo' }));
        await user.keyboard('{/Control}');
        expect(selectedNames()).toEqual(['Dog', 'Kangaroo']);
      });

      it('performs actions on double click and Enter while click selects', async () => {
        const user = userEvent.setup();
        const onAction = vi.fn();
        render(
          <Animals onAction={onAction} selectionBehavior="replace" selectionMode="multiple" />,
        );
        const dog = screen.getByRole('option', { name: 'Dog' });
        await user.click(dog);
        expect(selectedNames()).toEqual(['Dog']);
        expect(onAction).not.toHaveBeenCalled();
        await user.dblClick(dog);
        expect(onAction).toHaveBeenCalledWith('dog');
        onAction.mockClear();
        await user.keyboard('{Enter}');
        expect(onAction).toHaveBeenCalledWith('dog');
      });

      it('ignores Enter during IME composition and key repeats', async () => {
        const user = userEvent.setup();
        const onAction = vi.fn();
        render(<Animals onAction={onAction} />);
        const listbox = await focusList(user);
        fireEvent.keyDown(listbox, { key: 'Enter', isComposing: true });
        expect(onAction).not.toHaveBeenCalled();
        fireEvent.keyDown(listbox, { key: 'Enter' });
        fireEvent.keyDown(listbox, { key: 'Enter', repeat: true });
        fireEvent.keyDown(listbox, { key: 'Enter', repeat: true });
        expect(onAction).toHaveBeenCalledTimes(1);
      });

      it('enters toggle selection mode with a long press on touch', () => {
        vi.useFakeTimers();
        const onAction = vi.fn();
        render(
          <Animals onAction={onAction} selectionBehavior="replace" selectionMode="multiple" />,
        );
        const cat = screen.getByRole('option', { name: 'Cat' });
        const dog = screen.getByRole('option', { name: 'Dog' });
        // A tap performs the action.
        fireEvent.pointerDown(cat, { pointerType: 'touch', button: 0, pointerId: 1 });
        fireEvent.pointerUp(cat, { pointerType: 'touch', button: 0, pointerId: 1 });
        fireEvent.click(cat, { detail: 1 });
        expect(onAction).toHaveBeenCalledWith('cat');
        expect(selectedNames()).toEqual([]);

        // A long press selects and switches taps to toggling selection.
        fireEvent.pointerDown(cat, { pointerType: 'touch', button: 0, pointerId: 2 });
        act(() => {
          vi.advanceTimersByTime(600);
        });
        fireEvent.pointerUp(cat, { pointerType: 'touch', button: 0, pointerId: 2 });
        fireEvent.click(cat, { detail: 1 });
        expect(selectedNames()).toEqual(['Cat']);
        expect(onAction).toHaveBeenCalledTimes(1);

        fireEvent.pointerDown(dog, { pointerType: 'touch', button: 0, pointerId: 3 });
        fireEvent.pointerUp(dog, { pointerType: 'touch', button: 0, pointerId: 3 });
        fireEvent.click(dog, { detail: 1 });
        expect(selectedNames()).toEqual(['Cat', 'Dog']);
        expect(onAction).toHaveBeenCalledTimes(1);
      });
    });

    it('performs onAction for Enter and click when selection is off', async () => {
      const user = userEvent.setup();
      const onAction = vi.fn();
      const itemAction = vi.fn();
      render(
        <ListBox aria-label="Actions" onAction={onAction} selectionMode="none">
          <Option id="copy" onAction={itemAction}>
            Copy
          </Option>
          <Option id="paste">Paste</Option>
        </ListBox>,
      );
      await user.click(screen.getByRole('option', { name: 'Copy' }));
      expect(onAction).toHaveBeenLastCalledWith('copy');
      expect(itemAction).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('listbox')).toHaveFocus();
      await user.keyboard('{ArrowDown}{Enter}');
      expect(onAction).toHaveBeenLastCalledWith('paste');
      await user.keyboard(' ');
      expect(onAction).toHaveBeenCalledTimes(2);
    });

    it('treats actions as primary in toggle mode until something is selected', async () => {
      const user = userEvent.setup();
      const onAction = vi.fn();
      render(<Animals onAction={onAction} selectionMode="multiple" />);
      const listbox = await focusList(user);
      await user.keyboard('{Enter}');
      expect(onAction).toHaveBeenCalledWith('cat');
      await user.keyboard(' ');
      expect(selectedNames()).toEqual(['Cat']);
      // With a selection, Enter no longer triggers the action and clicks toggle selection.
      await user.keyboard('{ArrowDown}{Enter}');
      expect(onAction).toHaveBeenCalledTimes(1);
      expect(active(listbox)).toBe('Dog');
      await user.click(screen.getByRole('option', { name: 'Kangaroo' }));
      expect(selectedNames()).toEqual(['Cat', 'Kangaroo']);
      expect(onAction).toHaveBeenCalledTimes(1);
    });

    it('keeps disabledBehavior="selection" items focusable and actionable but not selectable', async () => {
      const user = userEvent.setup();
      const onAction = vi.fn();
      render(
        <ListBox
          aria-label="Animals"
          disabledBehavior="selection"
          disabledKeys={['dog']}
          onAction={onAction}
          selectionBehavior="replace"
          selectionMode="multiple"
        >
          <Option id="cat">Cat</Option>
          <Option id="dog">Dog</Option>
          <Option id="kangaroo" isDisabled>
            Kangaroo
          </Option>
        </ListBox>,
      );
      const listbox = await focusList(user);
      await user.keyboard('{ArrowDown}');
      expect(active(listbox)).toBe('Dog');
      const dog = screen.getByRole('option', { name: 'Dog' });
      expect(dog).not.toHaveAttribute('aria-disabled');
      expect(selectedNames()).toEqual([]);
      await user.keyboard('{Enter}');
      expect(onAction).toHaveBeenCalledWith('dog');
      await user.keyboard('{ArrowDown}');
      expect(active(listbox)).toBe('Kangaroo');
      expect(selectedNames()).toEqual([]);
      await user.keyboard('{Control>}a{/Control}');
      expect(selectedNames()).toEqual(['Cat']);
    });

    it('toggles selection for virtual clicks (screen readers) in replace mode', () => {
      render(<Animals selectionBehavior="replace" selectionMode="multiple" />);
      fireEvent.click(screen.getByRole('option', { name: 'Cat' }));
      fireEvent.click(screen.getByRole('option', { name: 'Dog' }));
      expect(selectedNames()).toEqual(['Cat', 'Dog']);
    });

    it('does nothing when the listbox is disabled', async () => {
      const user = userEvent.setup();
      const onSelectionChange = vi.fn();
      render(<Animals isDisabled onSelectionChange={onSelectionChange} />);
      const listbox = screen.getByRole('listbox');
      expect(listbox).toHaveAttribute('aria-disabled', 'true');
      expect(listbox).not.toHaveAttribute('tabindex');
      await user.click(screen.getByRole('option', { name: 'Cat' }));
      fireEvent.keyDown(listbox, { key: 'ArrowDown' });
      expect(onSelectionChange).not.toHaveBeenCalled();
      expect(listbox).not.toHaveAttribute('aria-activedescendant');
    });
  });
});
