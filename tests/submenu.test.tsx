import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../src';
import { Menu, MenuItem, MenuTrigger, SubmenuTrigger } from '../src/components/Menu';

afterEach(() => {
  vi.useRealTimers();
});

function rect(x: number, y: number, width: number, height: number) {
  return { x, y, left: x, top: y, width, height, right: x + width, bottom: y + height } as DOMRect;
}

function activeItem(menu: HTMLElement) {
  const id = menu.getAttribute('aria-activedescendant');
  return id ? document.getElementById(id) : null;
}

function renderMenu({
  onAction = vi.fn(),
  onSubAction = vi.fn(),
  onNestedAction = vi.fn(),
  locale = 'en-US',
  shareDisabled = false,
} = {}) {
  const result = render(
    <I18nProvider locale={locale}>
      <MenuTrigger label="Actions" onAction={onAction}>
        <MenuItem id="open">Open</MenuItem>
        <SubmenuTrigger delay={50}>
          <MenuItem id="share" isDisabled={shareDisabled}>
            Share
          </MenuItem>
          <Menu onAction={onSubAction}>
            <MenuItem id="email">Email</MenuItem>
            <SubmenuTrigger delay={50}>
              <MenuItem id="social">Social</MenuItem>
              <Menu onAction={onNestedAction}>
                <MenuItem id="mastodon">Mastodon</MenuItem>
                <MenuItem id="bluesky">Bluesky</MenuItem>
              </Menu>
            </SubmenuTrigger>
          </Menu>
        </SubmenuTrigger>
        <MenuItem id="delete">Delete</MenuItem>
      </MenuTrigger>
    </I18nProvider>,
  );
  return { ...result, onAction, onSubAction, onNestedAction };
}

async function openWithKeyboard(user: ReturnType<typeof userEvent.setup>) {
  const trigger = screen.getByRole('button', { name: 'Actions' });
  trigger.focus();
  await user.keyboard('{ArrowDown}');
  const menu = screen.getByRole('menu', { name: 'Actions' });
  await waitFor(() => expect(activeItem(menu)).toHaveTextContent('Open'));
  return { trigger, menu };
}

describe('SubmenuTrigger', () => {
  it('exposes submenu trigger semantics', async () => {
    const user = userEvent.setup();
    renderMenu();
    await openWithKeyboard(user);
    const share = screen.getByRole('menuitem', { name: 'Share' });
    expect(share).toHaveAttribute('aria-haspopup', 'menu');
    expect(share).toHaveAttribute('aria-expanded', 'false');
    expect(share).toHaveAttribute('data-has-submenu', 'true');
    expect(share).not.toHaveAttribute('data-open');
    expect(share).not.toHaveAttribute('aria-controls');
  });

  it('opens with ArrowRight, focuses the first item, and closes with ArrowLeft', async () => {
    const user = userEvent.setup();
    renderMenu();
    const { menu } = await openWithKeyboard(user);
    await user.keyboard('{ArrowDown}{ArrowRight}');

    const share = screen.getByRole('menuitem', { name: 'Share' });
    const submenu = screen.getByRole('menu', { name: 'Share' });
    expect(share).toHaveAttribute('aria-expanded', 'true');
    expect(share).toHaveAttribute('data-open', 'true');
    expect(share).toHaveAttribute('aria-controls', submenu.id);
    expect(submenu).toHaveAttribute('aria-labelledby', share.id);
    expect(submenu).toHaveAttribute('data-submenu-level', '1');
    await waitFor(() => expect(submenu).toHaveFocus());
    expect(activeItem(submenu)).toHaveTextContent('Email');

    await user.keyboard('{ArrowLeft}');
    expect(screen.queryByRole('menu', { name: 'Share' })).not.toBeInTheDocument();
    await waitFor(() => expect(menu).toHaveFocus());
    expect(activeItem(menu)).toBe(share);
  });

  it('opens with Enter and Space on the trigger item without firing onAction', async () => {
    const user = userEvent.setup();
    const { onAction } = renderMenu();
    await openWithKeyboard(user);
    await user.keyboard('{ArrowDown}{Enter}');
    const submenu = screen.getByRole('menu', { name: 'Share' });
    await waitFor(() => expect(submenu).toHaveFocus());
    await user.keyboard('{Escape}');
    expect(submenu).not.toBeInTheDocument();
    await user.keyboard(' ');
    expect(screen.getByRole('menu', { name: 'Share' })).toBeInTheDocument();
    expect(onAction).not.toHaveBeenCalled();
  });

  it('closes only the submenu with Escape, then the root menu', async () => {
    const user = userEvent.setup();
    renderMenu();
    const { trigger, menu } = await openWithKeyboard(user);
    await user.keyboard('{ArrowDown}{ArrowRight}');
    const submenu = screen.getByRole('menu', { name: 'Share' });
    await waitFor(() => expect(submenu).toHaveFocus());

    await user.keyboard('{Escape}');
    expect(submenu).not.toBeInTheDocument();
    expect(menu).toBeInTheDocument();
    await waitFor(() => expect(menu).toHaveFocus());

    await user.keyboard('{Escape}');
    expect(menu).not.toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('supports nested submenus where Escape closes only the deepest level', async () => {
    const user = userEvent.setup();
    const { onNestedAction, onAction, onSubAction } = renderMenu();
    const { trigger } = await openWithKeyboard(user);
    await user.keyboard('{ArrowDown}{ArrowRight}');
    const submenu = screen.getByRole('menu', { name: 'Share' });
    await waitFor(() => expect(submenu).toHaveFocus());
    await user.keyboard('{ArrowDown}{ArrowRight}');
    const nested = screen.getByRole('menu', { name: 'Social' });
    expect(nested).toHaveAttribute('data-submenu-level', '2');
    await waitFor(() => expect(nested).toHaveFocus());

    await user.keyboard('{Escape}');
    expect(nested).not.toBeInTheDocument();
    expect(submenu).toBeInTheDocument();
    await waitFor(() => expect(submenu).toHaveFocus());

    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(screen.getByRole('menu', { name: 'Social' })).toHaveFocus());
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onNestedAction).toHaveBeenCalledWith('bluesky');
    expect(onSubAction).not.toHaveBeenCalled();
    expect(onAction).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('reverses the open and close keys in RTL locales', async () => {
    const user = userEvent.setup();
    renderMenu({ locale: 'ar-AE' });
    const { menu } = await openWithKeyboard(user);
    await user.keyboard('{ArrowDown}{ArrowRight}');
    expect(screen.queryByRole('menu', { name: 'Share' })).not.toBeInTheDocument();
    await user.keyboard('{ArrowLeft}');
    const submenu = screen.getByRole('menu', { name: 'Share' });
    await waitFor(() => expect(submenu).toHaveFocus());
    await user.keyboard('{ArrowLeft}');
    expect(submenu).toBeInTheDocument();
    await user.keyboard('{ArrowRight}');
    expect(submenu).not.toBeInTheDocument();
    await waitFor(() => expect(menu).toHaveFocus());
  });

  it('opens on hover after the delay without moving focus, and closes all on selection', async () => {
    const user = userEvent.setup();
    const { onSubAction, onAction } = renderMenu();
    const { trigger, menu } = await openWithKeyboard(user);
    const share = screen.getByRole('menuitem', { name: 'Share' });
    await user.hover(share);
    expect(activeItem(menu)).toBe(share);
    expect(screen.queryByRole('menu', { name: 'Share' })).not.toBeInTheDocument();

    const submenu = await screen.findByRole('menu', { name: 'Share' });
    expect(menu).toHaveFocus();

    const email = within(submenu).getByRole('menuitem', { name: 'Email' });
    await user.hover(email);
    expect(submenu).toHaveFocus();
    expect(activeItem(submenu)).toBe(email);
    // The parent keeps the trigger as its active item while the submenu is focused.
    expect(activeItem(menu)).toBe(share);
    expect(share).toHaveAttribute('data-open', 'true');

    await user.click(email);
    expect(onSubAction).toHaveBeenCalledWith('email');
    expect(onAction).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('cancels a pending hover open when the pointer leaves', async () => {
    vi.useFakeTimers();
    renderMenu();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Actions' }), { key: 'ArrowDown' });
    const share = screen.getByRole('menuitem', { name: 'Share' });
    fireEvent.pointerEnter(share, { pointerType: 'mouse' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20);
    });
    fireEvent.pointerLeave(share, { pointerType: 'mouse' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(screen.queryByRole('menu', { name: 'Share' })).not.toBeInTheDocument();

    // Touch pointers never open on hover.
    fireEvent.pointerEnter(share, { pointerType: 'touch' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(screen.queryByRole('menu', { name: 'Share' })).not.toBeInTheDocument();
  });

  it('opens on click and closes when another parent item is hovered', async () => {
    const user = userEvent.setup();
    renderMenu();
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    const share = screen.getByRole('menuitem', { name: 'Share' });
    await user.click(share);
    expect(screen.getByRole('menu', { name: 'Share' })).toBeInTheDocument();
    expect(screen.getByRole('menu', { name: 'Actions' })).toBeInTheDocument();

    await user.hover(screen.getByRole('menuitem', { name: 'Delete' }));
    await waitFor(() =>
      expect(screen.queryByRole('menu', { name: 'Share' })).not.toBeInTheDocument(),
    );
  });

  it('closes the whole tree when Tab is pressed in a submenu', async () => {
    const user = userEvent.setup();
    renderMenu();
    const { trigger } = await openWithKeyboard(user);
    await user.keyboard('{ArrowDown}{ArrowRight}');
    await waitFor(() => expect(screen.getByRole('menu', { name: 'Share' })).toHaveFocus());
    await user.tab();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('does not open from a disabled trigger item', async () => {
    const user = userEvent.setup();
    renderMenu({ shareDisabled: true });
    const { menu } = await openWithKeyboard(user);
    const share = screen.getByRole('menuitem', { name: 'Share' });
    expect(share).not.toHaveAttribute('aria-haspopup');
    expect(share).toHaveAttribute('aria-disabled', 'true');
    // Disabled items are skipped by keyboard navigation.
    await user.keyboard('{ArrowDown}');
    expect(activeItem(menu)).toHaveTextContent('Delete');
    await user.click(share);
    expect(screen.queryByRole('menu', { name: 'Share' })).not.toBeInTheDocument();
  });

  it('keeps the submenu open while the pointer moves towards it', async () => {
    const user = userEvent.setup();
    renderMenu();
    const { menu } = await openWithKeyboard(user);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: HTMLElement) {
        return this.hasAttribute('data-submenu-level')
          ? rect(100, 0, 100, 300)
          : rect(0, 0, 100, 300);
      },
    );
    await user.keyboard('{ArrowDown}{ArrowRight}');
    await waitFor(() => expect(screen.getByRole('menu', { name: 'Share' })).toHaveFocus());

    const now = Date.now();
    const clock = vi.spyOn(Date, 'now');
    clock.mockReturnValue(now);
    fireEvent.pointerMove(window, { clientX: 50, clientY: 150, pointerType: 'mouse' });
    clock.mockReturnValue(now + 100);
    fireEvent.pointerMove(window, { clientX: 70, clientY: 150, pointerType: 'mouse' });
    expect(menu.style.pointerEvents).toBe('none');
    clock.mockReturnValue(now + 200);
    fireEvent.pointerMove(window, { clientX: 60, clientY: 40, pointerType: 'mouse' });
    clock.mockReturnValue(now + 300);
    fireEvent.pointerMove(window, { clientX: 40, clientY: 20, pointerType: 'mouse' });
    expect(menu.style.pointerEvents).toBe('');
    clock.mockRestore();
    vi.restoreAllMocks();
  });
});
