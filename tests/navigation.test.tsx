import { act, fireEvent, render, renderHook, screen } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import type { ComponentChildren } from 'preact';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider, useBreadcrumbItem, useBreadcrumbs } from '../src';
import { Breadcrumb, Breadcrumbs, Link, Separator, Toolbar } from '../src/components';
import {
  RouterProvider,
  handleLinkClick,
  openLink,
  shouldClientNavigate,
  useLinkProps,
  useRouter,
  useSyntheticLinkProps,
} from '../src/navigation/RouterProvider';

describe('useBreadcrumbs', () => {
  it('provides a default label unless one is given', () => {
    expect(renderHook(() => useBreadcrumbs()).result.current.navProps['aria-label']).toBe(
      'Breadcrumbs',
    );
    const labelled = renderHook(() => useBreadcrumbs({ 'aria-labelledby': 'heading' })).result
      .current.navProps;
    expect(labelled['aria-label']).toBeUndefined();
    expect(labelled['aria-labelledby']).toBe('heading');
    expect(
      renderHook(() => useBreadcrumbs({ 'aria-label': 'Trail' })).result.current.navProps[
        'aria-label'
      ],
    ).toBe('Trail');
  });

  it('marks current and disabled items', () => {
    const current = renderHook(() => useBreadcrumbItem({ isCurrent: true })).result.current;
    expect(current.itemProps['aria-current']).toBe('page');
    expect(current.itemProps['aria-disabled']).toBe(true);
    expect(current.isInteractive).toBe(false);
    const step = renderHook(() => useBreadcrumbItem({ isCurrent: true, 'aria-current': 'step' }))
      .result.current;
    expect(step.itemProps['aria-current']).toBe('step');
    const disabled = renderHook(() => useBreadcrumbItem({ isDisabled: true })).result.current;
    expect(disabled.itemProps['aria-current']).toBeUndefined();
    expect(disabled.itemProps['aria-disabled']).toBe(true);
    const heading = renderHook(() => useBreadcrumbItem({ elementType: 'h1', isCurrent: true }))
      .result.current;
    expect(heading.itemProps['aria-disabled']).toBeUndefined();
    expect(
      renderHook(() => useBreadcrumbItem({ isCurrent: true, autoFocus: true })).result.current
        .itemProps.tabIndex,
    ).toBe(-1);
  });
});

describe('Breadcrumbs', () => {
  it('marks the last breadcrumb as the current page automatically', () => {
    render(
      <Breadcrumbs>
        <Breadcrumb href="/">Home</Breadcrumb>
        <Breadcrumb href="/docs">Docs</Breadcrumb>
        <Breadcrumb href="/docs/tabs">Tabs</Breadcrumb>
      </Breadcrumbs>,
    );
    expect(screen.getAllByRole('link')).toHaveLength(2);
    const current = screen.getByText('Tabs');
    expect(current).toHaveAttribute('aria-current', 'page');
    expect(current).toHaveAttribute('aria-disabled', 'true');
    expect(current).not.toHaveAttribute('href');
    expect(current.closest('li')).toHaveAttribute('data-current', 'true');
    expect(screen.getByRole('link', { name: 'Home' }).closest('li')).not.toHaveAttribute(
      'data-current',
    );
  });

  it('calls onAction with the pressed breadcrumb id and supports isDisabled', async () => {
    const onAction = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <Breadcrumbs onAction={onAction}>
        <Breadcrumb href="#home" id="home">
          Home
        </Breadcrumb>
        <Breadcrumb id="current">Current</Breadcrumb>
      </Breadcrumbs>,
    );
    await user.click(screen.getByRole('link', { name: 'Home' }));
    expect(onAction).toHaveBeenCalledWith('home');
    await user.click(screen.getByText('Current'));
    expect(onAction).toHaveBeenCalledTimes(1);

    rerender(
      <Breadcrumbs isDisabled onAction={onAction}>
        <Breadcrumb href="#home" id="home">
          Home
        </Breadcrumb>
        <Breadcrumb id="current">Current</Breadcrumb>
      </Breadcrumbs>,
    );
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('Home')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('navigation')).toHaveAttribute('data-disabled', 'true');
  });

  it('navigates breadcrumb links through the client router', async () => {
    const navigate = vi.fn();
    const user = userEvent.setup();
    render(
      <RouterProvider navigate={navigate} useHref={(href) => `/base${href}`}>
        <Breadcrumbs>
          <Breadcrumb href="/home">Home</Breadcrumb>
          <Breadcrumb>Here</Breadcrumb>
        </Breadcrumbs>
      </RouterProvider>,
    );
    const link = screen.getByRole('link', { name: 'Home' });
    expect(link).toHaveAttribute('href', '/base/home');
    await user.click(link);
    expect(navigate).toHaveBeenCalledWith('/home', undefined);
  });
});

function ToolbarFixture({ locale = 'en-US', vertical = false }) {
  return (
    <I18nProvider locale={locale}>
      <button>Before</button>
      <Toolbar aria-label="Tools" orientation={vertical ? 'vertical' : 'horizontal'}>
        <Toolbar aria-label="Align text" orientation={vertical ? 'vertical' : 'horizontal'}>
          <button>Align left</button>
          <button>Align center</button>
          <button>Align right</button>
        </Toolbar>
        <Separator orientation={vertical ? 'horizontal' : 'vertical'} />
        <Toolbar aria-label="Zoom" orientation={vertical ? 'vertical' : 'horizontal'}>
          <button>Zoom in</button>
          <button>Zoom out</button>
        </Toolbar>
      </Toolbar>
      <button>After</button>
    </I18nProvider>
  );
}

const button = (name: string) => screen.getByRole('button', { name });

describe('Toolbar', () => {
  it('renders nested toolbars as groups', () => {
    render(<ToolbarFixture />);
    const toolbar = screen.getByRole('toolbar', { name: 'Tools' });
    expect(toolbar).toHaveAttribute('aria-orientation', 'horizontal');
    expect(toolbar).toHaveAttribute('data-orientation', 'horizontal');
    expect(screen.getAllByRole('toolbar')).toHaveLength(1);
    expect(screen.getByRole('group', { name: 'Align text' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Zoom' })).toBeInTheDocument();
  });

  it('prefers aria-label over aria-labelledby', () => {
    render(
      <>
        <h2 id="toolbar-heading">Heading</h2>
        <Toolbar aria-label="Label" aria-labelledby="toolbar-heading">
          <button>One</button>
        </Toolbar>
      </>,
    );
    expect(screen.getByRole('toolbar')).not.toHaveAttribute('aria-labelledby');
  });

  it('navigates across nested groups without wrapping', async () => {
    const user = userEvent.setup();
    render(<ToolbarFixture />);
    await user.tab();
    await user.tab();
    expect(button('Align left')).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(button('Align center')).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(button('Align center')).toHaveFocus();
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(button('Zoom in')).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(button('Align right')).toHaveFocus();
    await user.keyboard('{Home}');
    expect(button('Align left')).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(button('Align left')).toHaveFocus();
    await user.keyboard('{End}{ArrowRight}');
    expect(button('Zoom out')).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(button('Zoom out')).toHaveFocus();
  });

  it('exits on Tab and restores the last focused item on keyboard re-entry', async () => {
    const user = userEvent.setup();
    render(<ToolbarFixture />);
    act(() => button('Align center').focus());
    fireEvent.keyDown(button('Align center'), { key: 'Tab' });
    // Tab moves to the last item; the browser then moves focus past it.
    expect(button('Zoom out')).toHaveFocus();
    act(() => button('After').focus());
    await user.tab({ shift: true });
    expect(button('Align center')).toHaveFocus();

    fireEvent.keyDown(button('Align center'), { key: 'Tab', shiftKey: true });
    expect(button('Align left')).toHaveFocus();
    act(() => button('Before').focus());
    await user.tab();
    expect(button('Align center')).toHaveFocus();
  });

  it('does not restore focus when the pointer enters the toolbar', async () => {
    const user = userEvent.setup();
    render(<ToolbarFixture />);
    await user.click(button('Align right'));
    await user.click(button('After'));
    await user.click(button('Zoom in'));
    expect(button('Zoom in')).toHaveFocus();
  });

  it('reverses horizontal arrows in RTL', async () => {
    const user = userEvent.setup();
    render(<ToolbarFixture locale="he-IL" />);
    await user.tab();
    await user.tab();
    await user.keyboard('{ArrowLeft}');
    expect(button('Align center')).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(button('Align center')).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(button('Align left')).toHaveFocus();
  });

  it('uses up/down for vertical toolbars, also in RTL', async () => {
    const user = userEvent.setup();
    render(<ToolbarFixture locale="he-IL" vertical />);
    await user.tab();
    await user.tab();
    await user.keyboard('{ArrowDown}');
    expect(button('Align center')).toHaveFocus();
    await user.keyboard('{ArrowLeft}{ArrowRight}');
    expect(button('Align center')).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(button('Align left')).toHaveFocus();
  });

  it('includes links, inputs, and programmatically focusable items but skips disabled ones', async () => {
    const user = userEvent.setup();
    render(
      <Toolbar aria-label="Mixed">
        <a href="#x">Link</a>
        <button disabled>Disabled</button>
        <input aria-label="Font size" />
        <div aria-label="Custom" role="button" tabIndex={-1}>
          Custom
        </div>
      </Toolbar>,
    );
    act(() => screen.getByRole('link').focus());
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('textbox')).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'ArrowRight' });
    expect(screen.getByRole('button', { name: 'Custom' })).toHaveFocus();
  });

  it('ignores arrow keys from portalled content outside the toolbar DOM', () => {
    const outside = document.createElement('button');
    document.body.append(outside);
    render(
      <Toolbar aria-label="Tools">
        <button>One</button>
        <button>Two</button>
      </Toolbar>,
    );
    act(() => outside.focus());
    const toolbar = screen.getByRole('toolbar');
    const event = new KeyboardEvent('keydown', {
      key: 'ArrowRight',
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(event, 'target', { value: outside });
    toolbar.dispatchEvent(event);
    expect(outside).toHaveFocus();
    outside.remove();
  });
});

function TestRouter({
  children,
  navigate,
}: {
  children: ComponentChildren;
  navigate: (path: string) => void;
}) {
  return <RouterProvider navigate={navigate}>{children}</RouterProvider>;
}

describe('RouterProvider and links', () => {
  function anchor(attrs: Record<string, string> = {}) {
    const link = document.createElement('a');
    link.href = attrs.href ?? '/path';
    for (const [key, value] of Object.entries(attrs)) link.setAttribute(key, value);
    document.body.append(link);
    return link;
  }

  it('decides when a client router should handle navigation', () => {
    const link = anchor();
    expect(shouldClientNavigate(link, {})).toBe(true);
    for (const modifier of ['metaKey', 'ctrlKey', 'altKey', 'shiftKey'])
      expect(shouldClientNavigate(link, { [modifier]: true })).toBe(false);
    expect(shouldClientNavigate(anchor({ target: '_blank' }), {})).toBe(false);
    expect(shouldClientNavigate(anchor({ target: '_self' }), {})).toBe(true);
    expect(shouldClientNavigate(anchor({ download: '' }), {})).toBe(false);
    expect(shouldClientNavigate(anchor({ href: 'https://example.com/elsewhere' }), {})).toBe(false);
    document.body.replaceChildren();
  });

  it('dispatches a modifier-carrying click with openLink', () => {
    const link = anchor();
    const onClick = vi.fn((event: MouseEvent) => event.preventDefault());
    link.addEventListener('click', onClick);
    openLink(link, { metaKey: true, shiftKey: true });
    const event = onClick.mock.calls[0]![0];
    expect(event.metaKey).toBe(true);
    expect(event.shiftKey).toBe(true);
    expect(event.ctrlKey).toBe(false);
    expect(document.activeElement).toBe(link);
    document.body.replaceChildren();
  });

  it('navigates in-app on plain clicks and natively with modifiers', async () => {
    const navigate = vi.fn();
    const user = userEvent.setup();
    render(
      <TestRouter navigate={navigate}>
        <Link href="/inbox">Inbox</Link>
        <Link href="/new" target="_blank">
          New window
        </Link>
      </TestRouter>,
    );
    await user.click(screen.getByRole('link', { name: 'Inbox' }));
    expect(navigate).toHaveBeenCalledWith('/inbox', undefined);
    navigate.mockClear();
    const nativeClick = vi.fn((event: Event) => event.preventDefault());
    document.addEventListener('click', nativeClick);
    fireEvent.click(screen.getByRole('link', { name: 'Inbox' }), { metaKey: true });
    fireEvent.click(screen.getByRole('link', { name: 'New window' }));
    expect(navigate).not.toHaveBeenCalled();
    document.removeEventListener('click', nativeClick);
  });

  it('opens synthetic links through router.open', () => {
    const navigate = vi.fn();
    let router!: ReturnType<typeof useRouter>;
    let synthetic!: Record<string, string | undefined>;
    function Capture() {
      router = useRouter();
      synthetic = useSyntheticLinkProps({
        href: '/settings',
        target: '_self',
        rel: 'noopener',
        download: false,
      });
      return null;
    }
    render(
      <RouterProvider navigate={navigate} useHref={(href) => `/app${href}`}>
        <Capture />
      </RouterProvider>,
    );
    expect(synthetic).toMatchObject({ 'data-href': '/app/settings', 'data-target': '_self' });
    expect(synthetic['data-download']).toBeUndefined();
    const row = document.createElement('div');
    row.setAttribute('data-href', '/settings');
    document.body.append(row);
    router.open(row, {}, '/settings', { replace: true });
    expect(navigate).toHaveBeenCalledWith('/settings', { replace: true });
    expect(row.querySelector('a')).toBeNull();

    navigate.mockClear();
    const nativeClick = vi.fn((event: Event) => event.preventDefault());
    row.addEventListener('click', nativeClick);
    router.open(row, { ctrlKey: true }, '/settings');
    expect(navigate).not.toHaveBeenCalled();
    expect(nativeClick).toHaveBeenCalledTimes(1);
    row.remove();
  });

  it('opens natively without a router and ignores elements without data-href', () => {
    let router!: ReturnType<typeof useRouter>;
    function Capture() {
      router = useRouter();
      return null;
    }
    render(<Capture />);
    expect(router.isNative).toBe(true);
    const link = anchor();
    const onClick = vi.fn((event: Event) => event.preventDefault());
    link.addEventListener('click', onClick);
    router.open(link, { altKey: true }, '/path');
    expect(onClick).toHaveBeenCalledTimes(1);
    router.open(document.createElement('div'), {}, '/path');
    document.body.replaceChildren();
  });

  it('resolves link props through useHref and handles clicks with handleLinkClick', () => {
    const navigate = vi.fn();
    let props!: ReturnType<typeof useLinkProps>;
    let router!: ReturnType<typeof useRouter>;
    function Capture() {
      router = useRouter();
      props = useLinkProps({ href: '/a', target: undefined, rel: 'next' });
      return null;
    }
    render(
      <RouterProvider navigate={navigate} useHref={(href) => `#${href}`}>
        <Capture />
      </RouterProvider>,
    );
    expect(props).toEqual({ href: '#/a', rel: 'next' });
    const link = anchor();
    link.addEventListener('click', (event) => handleLinkClick(event, router, '/path'));
    fireEvent.click(link);
    expect(navigate).toHaveBeenCalledWith('/path', undefined);
    document.body.replaceChildren();
  });
});
