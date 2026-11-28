import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Menu, MenuItem, MenuTrigger } from '../src/components';
import { MenuSection } from '../src/components/Menu';
import { RouterProvider } from '../src';

afterEach(() => {
  vi.useRealTimers();
});

function activeItem(menu: HTMLElement) {
  const id = menu.getAttribute('aria-activedescendant');
  return id ? document.getElementById(id) : null;
}

describe('menu primitives', () => {
  it('navigates, skips disabled items, and dispatches actions', async () => {
    const onAction = vi.fn();
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <Menu aria-label="Actions" onAction={onAction} onClose={onClose}>
        <MenuItem id="edit">Edit</MenuItem>
        <MenuItem id="delete" isDisabled>
          Delete
        </MenuItem>
        <MenuItem id="duplicate">Duplicate</MenuItem>
      </Menu>,
    );

    const menu = screen.getByRole('menu', { name: 'Actions' });
    await waitFor(() => expect(menu).toHaveFocus());
    expect(menu).toHaveAttribute('aria-activedescendant', expect.stringContaining('edit'));

    await user.keyboard('{ArrowDown}{Enter}');
    expect(onAction).toHaveBeenLastCalledWith('duplicate');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('opens from arrow keys, dismisses with Escape, and restores trigger focus', async () => {
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    render(
      <MenuTrigger label="More actions" onOpenChange={onOpenChange}>
        <MenuItem id="first">First</MenuItem>
        <MenuItem id="last">Last</MenuItem>
      </MenuTrigger>,
    );
    const trigger = screen.getByRole('button', { name: 'More actions' });
    trigger.focus();

    await user.keyboard('{ArrowUp}');
    const menu = screen.getByRole('menu', { name: 'More actions' });
    await waitFor(() => expect(menu).toHaveFocus());
    expect(menu).toHaveAttribute('aria-activedescendant', expect.stringContaining('last'));

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it('supports checkbox and radio menu item state', () => {
    render(
      <Menu aria-label="View" selectedKeys={['sidebar', 'comfortable']}>
        <MenuItem id="sidebar" type="checkbox">
          Sidebar
        </MenuItem>
        <MenuItem id="comfortable" type="radio">
          Comfortable
        </MenuItem>
      </Menu>,
    );

    expect(screen.getByRole('menuitemcheckbox', { name: 'Sidebar' })).toBeChecked();
    expect(screen.getByRole('menuitemradio', { name: 'Comfortable' })).toBeChecked();
  });
});

function renderTrigger(props: Partial<Parameters<typeof MenuTrigger>[0]> = {}) {
  return render(
    <>
      <MenuTrigger label="Edit" {...props}>
        <MenuItem id="cut">Cut</MenuItem>
        <MenuItem id="copy">Copy</MenuItem>
        <MenuItem id="paste">Paste</MenuItem>
      </MenuTrigger>
      <input aria-label="Outside" />
    </>,
  );
}

describe('MenuTrigger', () => {
  it('wires aria-haspopup, aria-expanded, aria-controls, and labelling', async () => {
    const user = userEvent.setup();
    renderTrigger();
    const trigger = screen.getByRole('button', { name: 'Edit' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).not.toHaveAttribute('aria-controls');

    await user.click(trigger);
    const menu = screen.getByRole('menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(trigger).toHaveAttribute('aria-controls', menu.id);
    expect(trigger).toHaveAttribute('data-open', 'true');
    expect(menu).toHaveAttribute('aria-labelledby', trigger.id);
    expect(menu).toHaveAccessibleName('Edit');
  });

  it('opens on mouse press without an active item, then arrows move to the first item', async () => {
    const user = userEvent.setup();
    renderTrigger();
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const menu = screen.getByRole('menu');
    await waitFor(() => expect(menu).toHaveFocus());
    expect(menu).not.toHaveAttribute('aria-activedescendant');

    await user.keyboard('{ArrowDown}');
    expect(activeItem(menu)).toHaveTextContent('Cut');
    await user.keyboard('{ArrowUp}');
    expect(activeItem(menu)).toHaveTextContent('Paste');
  });

  it('opens with Enter and Space focusing the first item', async () => {
    const user = userEvent.setup();
    renderTrigger();
    const trigger = screen.getByRole('button', { name: 'Edit' });
    trigger.focus();

    await user.keyboard('{Enter}');
    let menu = screen.getByRole('menu');
    await waitFor(() => expect(activeItem(menu)).toHaveTextContent('Cut'));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(trigger).toHaveFocus());

    await user.keyboard(' ');
    menu = screen.getByRole('menu');
    await waitFor(() => expect(activeItem(menu)).toHaveTextContent('Cut'));
  });

  it('toggles closed when the trigger is pressed while open', async () => {
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    renderTrigger({ onOpenChange });
    const trigger = screen.getByRole('button', { name: 'Edit' });
    await user.click(trigger);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await user.click(trigger);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
  });

  it('closes on Tab and restores focus to the trigger', async () => {
    const user = userEvent.setup();
    renderTrigger();
    const trigger = screen.getByRole('button', { name: 'Edit' });
    trigger.focus();
    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(screen.getByRole('menu')).toHaveFocus());
    await user.tab();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    // Focus returns to the trigger; in browsers the default Tab action then moves onwards.
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('closes when interacting outside without stealing focus back', async () => {
    const user = userEvent.setup();
    renderTrigger();
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await waitFor(() => expect(screen.getByRole('menu')).toHaveFocus());
    const outside = screen.getByRole('textbox', { name: 'Outside' });
    await user.click(outside);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await Promise.resolve();
    expect(outside).toHaveFocus();
  });

  it('does not open when disabled', async () => {
    const user = userEvent.setup();
    renderTrigger({ isDisabled: true });
    const trigger = screen.getByRole('button', { name: 'Edit' });
    await user.click(trigger);
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('supports controlled open state', async () => {
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <MenuTrigger isOpen={false} label="Edit" onOpenChange={onOpenChange}>
        <MenuItem id="cut">Cut</MenuItem>
      </MenuTrigger>,
    );
    await user.click(screen.getByRole('button'));
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    rerender(
      <MenuTrigger isOpen label="Edit" onOpenChange={onOpenChange}>
        <MenuItem id="cut">Cut</MenuItem>
      </MenuTrigger>,
    );
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });

  it('supports press-drag-release selection from the trigger', async () => {
    const onAction = vi.fn();
    const user = userEvent.setup();
    renderTrigger({ onAction });
    const trigger = screen.getByRole('button', { name: 'Edit' });
    await user.pointer({ keys: '[MouseLeft>]', target: trigger });
    const item = screen.getByRole('menuitem', { name: 'Copy' });
    await user.pointer({ target: item });
    await user.pointer({ keys: '[/MouseLeft]', target: item });
    expect(onAction).toHaveBeenCalledWith('copy');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  describe('longPress trigger', () => {
    it('ignores press and plain keys but opens with Alt+ArrowDown and describes the gesture', async () => {
      const user = userEvent.setup();
      renderTrigger({ trigger: 'longPress' });
      const trigger = screen.getByRole('button', { name: 'Edit' });
      await waitFor(() =>
        expect(trigger).toHaveAccessibleDescription(
          'Long press or press Alt + ArrowDown to open menu',
        ),
      );
      await user.click(trigger);
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      trigger.focus();
      await user.keyboard('{Enter}{ArrowDown}');
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();

      await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
      const menu = screen.getByRole('menu');
      await waitFor(() => expect(activeItem(menu)).toHaveTextContent('Cut'));
    });

    it('opens after holding the pointer', async () => {
      vi.useFakeTimers();
      renderTrigger({ trigger: 'longPress' });
      const trigger = screen.getByRole('button', { name: 'Edit' });
      fireEvent.pointerDown(trigger, { button: 0, pointerId: 1, pointerType: 'touch' });
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(screen.getByRole('menu')).toBeInTheDocument();
      fireEvent.pointerUp(trigger, { button: 0, pointerId: 1, pointerType: 'touch' });
      fireEvent.click(trigger);
      expect(screen.getByRole('menu')).toBeInTheDocument();
    });
  });

  it('supports a contextMenu trigger without popup state attributes', () => {
    renderTrigger({ trigger: 'contextMenu' });
    const trigger = screen.getByRole('button', { name: 'Edit' });
    expect(trigger).not.toHaveAttribute('aria-haspopup');
    expect(trigger).not.toHaveAttribute('aria-expanded');
    fireEvent.click(trigger);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    const event = fireEvent.contextMenu(trigger);
    expect(event).toBe(false);
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });
});

describe('Menu items', () => {
  it('calls item-level and menu-level onAction', async () => {
    const onAction = vi.fn();
    const onItemAction = vi.fn();
    const user = userEvent.setup();
    render(
      <Menu aria-label="Actions" onAction={onAction}>
        <MenuItem id="open" onAction={onItemAction}>
          Open
        </MenuItem>
        <MenuItem id="close">Close</MenuItem>
      </Menu>,
    );
    await user.click(screen.getByRole('menuitem', { name: 'Open' }));
    expect(onItemAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenLastCalledWith('open');
  });

  it('does not act on disabled items or disabledKeys', async () => {
    const onAction = vi.fn();
    const user = userEvent.setup();
    render(
      <Menu aria-label="Actions" disabledKeys={['b']} onAction={onAction}>
        <MenuItem id="a" isDisabled>
          A
        </MenuItem>
        <MenuItem id="b">B</MenuItem>
        <MenuItem id="c">C</MenuItem>
      </Menu>,
    );
    const b = screen.getByRole('menuitem', { name: 'B' });
    expect(b).toHaveAttribute('aria-disabled', 'true');
    expect(b).toHaveAttribute('data-disabled', 'true');
    await user.click(screen.getByRole('menuitem', { name: 'A' }));
    await user.click(b);
    expect(onAction).not.toHaveBeenCalled();
    const menu = screen.getByRole('menu');
    await waitFor(() => expect(activeItem(menu)).toHaveTextContent('C'));
  });

  it('moves virtual focus on hover and marks hovered items', async () => {
    const user = userEvent.setup();
    render(
      <Menu aria-label="Actions" autoFocus={false}>
        <MenuItem id="a">A</MenuItem>
        <MenuItem id="b">B</MenuItem>
      </Menu>,
    );
    const b = screen.getByRole('menuitem', { name: 'B' });
    await user.hover(b);
    const menu = screen.getByRole('menu');
    expect(menu).toHaveFocus();
    expect(activeItem(menu)).toBe(b);
    expect(b).toHaveAttribute('data-focused', 'true');
    expect(b).toHaveAttribute('data-hovered', 'true');
    await user.unhover(b);
    expect(b).not.toHaveAttribute('data-hovered');
  });

  it('wraps by default, supports Home/End, and respects shouldFocusWrap={false}', async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <Menu aria-label="Wrap">
        <MenuItem id="a">A</MenuItem>
        <MenuItem id="b">B</MenuItem>
        <MenuItem id="c">C</MenuItem>
      </Menu>,
    );
    const menu = screen.getByRole('menu');
    await waitFor(() => expect(activeItem(menu)).toHaveTextContent('A'));
    await user.keyboard('{ArrowUp}');
    expect(activeItem(menu)).toHaveTextContent('C');
    await user.keyboard('{ArrowDown}');
    expect(activeItem(menu)).toHaveTextContent('A');
    await user.keyboard('{End}');
    expect(activeItem(menu)).toHaveTextContent('C');
    await user.keyboard('{Home}');
    expect(activeItem(menu)).toHaveTextContent('A');
    unmount();

    render(
      <Menu aria-label="No wrap" shouldFocusWrap={false}>
        <MenuItem id="a">A</MenuItem>
        <MenuItem id="b">B</MenuItem>
      </Menu>,
    );
    const noWrap = screen.getByRole('menu');
    await waitFor(() => expect(activeItem(noWrap)).toHaveTextContent('A'));
    await user.keyboard('{ArrowUp}');
    expect(activeItem(noWrap)).toHaveTextContent('A');
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(activeItem(noWrap)).toHaveTextContent('B');
  });

  it('supports typeahead, including multi-character search, textValue, and spaces', async () => {
    const user = userEvent.setup();
    render(
      <Menu aria-label="Fruit">
        <MenuItem id="apple">Apple</MenuItem>
        <MenuItem id="banana">Banana</MenuItem>
        <MenuItem id="blueberry">Blueberry</MenuItem>
        <MenuItem id="red-currant" textValue="Red currant">
          <span>🍒</span> Red currant
        </MenuItem>
      </Menu>,
    );
    const menu = screen.getByRole('menu');
    await waitFor(() => expect(activeItem(menu)).toHaveTextContent('Apple'));
    await user.keyboard('b');
    expect(activeItem(menu)).toHaveTextContent('Banana');
    await user.keyboard('l');
    expect(activeItem(menu)).toHaveTextContent('Blueberry');
    // The search string resets after a second of inactivity.
    const now = performance.now();
    const spy = vi.spyOn(performance, 'now').mockReturnValue(now + 1500);
    await user.keyboard('red c');
    spy.mockRestore();
    expect(activeItem(menu)).toHaveTextContent('Red currant');
  });

  it('derives radio roles from selectionMode="single" and closes after selection', async () => {
    const onSelectionChange = vi.fn();
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <Menu
        aria-label="Sort"
        defaultSelectedKeys={['name']}
        onClose={onClose}
        onSelectionChange={onSelectionChange}
        selectionMode="single"
      >
        <MenuItem id="name">Name</MenuItem>
        <MenuItem id="date">Date</MenuItem>
      </Menu>,
    );
    const name = screen.getByRole('menuitemradio', { name: 'Name' });
    const date = screen.getByRole('menuitemradio', { name: 'Date' });
    expect(name).toBeChecked();
    expect(name).toHaveAttribute('data-selection-mode', 'single');
    // Opening focuses the selected item.
    await waitFor(() => expect(activeItem(screen.getByRole('menu'))).toBe(name));
    await user.click(date);
    expect(date).toBeChecked();
    expect(name).not.toBeChecked();
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['date']));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps multiple-selection menus open for pointer and Space, but closes on Enter', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <Menu aria-label="Columns" onClose={onClose} selectionMode="multiple">
        <MenuItem id="name">Name</MenuItem>
        <MenuItem id="size">Size</MenuItem>
        <MenuItem id="kind">Kind</MenuItem>
      </Menu>,
    );
    const items = screen.getAllByRole('menuitemcheckbox');
    await user.click(items[0]!);
    expect(items[0]).toBeChecked();
    expect(onClose).not.toHaveBeenCalled();

    const menu = screen.getByRole('menu');
    await waitFor(() => expect(menu).toHaveFocus());
    await user.keyboard('{ArrowDown} ');
    expect(items[1]).toBeChecked();
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard('{ArrowDown}{Enter}');
    expect(items[2]).toBeChecked();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('honors shouldCloseOnSelect on the menu, sections, and items', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <Menu aria-label="Actions" onClose={onClose} shouldCloseOnSelect={false}>
        <MenuItem id="stay">Stay</MenuItem>
        <MenuItem id="leave" shouldCloseOnSelect>
          Leave
        </MenuItem>
        <MenuSection aria-label="Section" shouldCloseOnSelect>
          <MenuItem id="section-leave">Section leave</MenuItem>
        </MenuSection>
      </Menu>,
    );
    await user.click(screen.getByRole('menuitem', { name: 'Stay' }));
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole('menuitem', { name: 'Leave' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('menuitem', { name: 'Section leave' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('supports the deprecated closeOnSelect prop', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <Menu aria-label="Actions" closeOnSelect={false} onClose={onClose}>
        <MenuItem id="a">A</MenuItem>
      </Menu>,
    );
    await user.click(screen.getByRole('menuitem'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('renders labelled sections with group semantics', () => {
    render(
      <Menu aria-label="Edit">
        <MenuSection heading="Clipboard">
          <MenuItem id="cut">Cut</MenuItem>
          <MenuItem id="copy">Copy</MenuItem>
        </MenuSection>
        <MenuSection aria-label="History">
          <MenuItem id="undo">Undo</MenuItem>
        </MenuSection>
      </Menu>,
    );
    const groups = screen.getAllByRole('group');
    expect(groups[0]).toHaveAccessibleName('Clipboard');
    expect(within(groups[0]!).getAllByRole('menuitem')).toHaveLength(2);
    expect(groups[1]).toHaveAccessibleName('History');
  });

  it('ignores empty section headings', () => {
    render(
      <Menu aria-label="Edit">
        <MenuSection aria-label="Unnamed" heading="">
          <MenuItem id="cut">Cut</MenuItem>
        </MenuSection>
      </Menu>,
    );
    expect(screen.getByRole('group', { name: 'Unnamed' })).not.toHaveAttribute('aria-labelledby');
  });

  it('navigates across sections', async () => {
    const user = userEvent.setup();
    render(
      <Menu aria-label="Edit">
        <MenuSection heading="Clipboard">
          <MenuItem id="cut">Cut</MenuItem>
        </MenuSection>
        <MenuSection heading="History">
          <MenuItem id="undo">Undo</MenuItem>
        </MenuSection>
      </Menu>,
    );
    const menu = screen.getByRole('menu');
    await waitFor(() => expect(activeItem(menu)).toHaveTextContent('Cut'));
    await user.keyboard('{ArrowDown}');
    expect(activeItem(menu)).toHaveTextContent('Undo');
  });

  it('renders an empty state', () => {
    render(<Menu aria-label="Empty" renderEmptyState={() => 'No actions'} children={[]} />);
    const menu = screen.getByRole('menu');
    expect(menu).toHaveTextContent('No actions');
    expect(menu).toHaveAttribute('data-empty', 'true');
  });

  describe('links', () => {
    it('renders link items and closes after activating them with the keyboard', async () => {
      const onClose = vi.fn();
      const onClick = vi.fn((event: MouseEvent) => event.preventDefault());
      const user = userEvent.setup();
      render(
        <Menu aria-label="Links" onClose={onClose} selectionMode="multiple">
          <MenuItem href="https://example.com/a" id="a" onClick={onClick}>
            Site A
          </MenuItem>
          <MenuItem id="b">B</MenuItem>
        </Menu>,
      );
      const link = screen.getByRole('menuitemcheckbox', { name: 'Site A' });
      expect(link.tagName).toBe('A');
      expect(link).toHaveAttribute('href', 'https://example.com/a');
      expect(link).toHaveAttribute('tabindex', '-1');

      await waitFor(() => expect(screen.getByRole('menu')).toHaveFocus());
      await user.keyboard('{Enter}');
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('navigates through RouterProvider for client-side links', async () => {
      const navigate = vi.fn();
      const user = userEvent.setup();
      render(
        <RouterProvider navigate={navigate}>
          <Menu aria-label="Links">
            <MenuItem href="/settings" id="settings" routerOptions={{ replace: true }}>
              Settings
            </MenuItem>
          </Menu>
        </RouterProvider>,
      );
      await user.click(screen.getByRole('menuitem', { name: 'Settings' }));
      expect(navigate).toHaveBeenCalledWith('/settings', { replace: true });
    });
  });
});
