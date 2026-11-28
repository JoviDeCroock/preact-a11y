/*
 * Test cases adapted from React Aria's useButton and useLink tests.
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { act, fireEvent, render, screen } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'preact/hooks';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '../src/components/Button';
import { Link } from '../src/components/Link';
import { ToggleButton } from '../src/components/ToggleButton';
import { useButton, type AriaButtonProps } from '../src/hooks/useButton';
import { useLink, type AriaLinkProps } from '../src/hooks/useLink';
import { useToggleButton } from '../src/hooks/useToggleButton';
import { RouterProvider } from '../src/navigation/RouterProvider';

function renderHook<T>(hook: () => T): { current: T } {
  const result = { current: undefined as T };
  function Probe() {
    result.current = hook();
    return null;
  }
  render(<Probe />);
  return result;
}

describe('useButton', () => {
  it('handles defaults', () => {
    const { buttonProps } = renderHook(() => useButton({})).current;
    expect(typeof buttonProps.onClick).toBe('function');
    expect(buttonProps.type).toBe('button');
    expect(buttonProps.role).toBeUndefined();
  });

  it('handles elements other than button', () => {
    const { buttonProps } = renderHook(() => useButton({ elementType: 'a' })).current;
    expect(buttonProps.role).toBe('button');
    expect(buttonProps.tabIndex).toBe(0);
    expect(buttonProps['aria-disabled']).toBeUndefined();
    expect((buttonProps as Record<string, unknown>).href).toBeUndefined();
    expect(typeof buttonProps.onKeyDown).toBe('function');
    expect((buttonProps as Record<string, unknown>).rel).toBeUndefined();
    expect(buttonProps.type).toBeUndefined();
  });

  it('handles elements other than button when disabled', () => {
    const { buttonProps } = renderHook(() =>
      useButton({ elementType: 'a', isDisabled: true, href: '/x' }),
    ).current;
    expect(buttonProps.role).toBe('button');
    expect(buttonProps.tabIndex).toBeUndefined();
    expect(buttonProps['aria-disabled']).toBe(true);
    expect((buttonProps as Record<string, unknown>).href).toBeUndefined();
  });

  it('passes link attributes through for anchors', () => {
    const { buttonProps } = renderHook(() =>
      useButton({ elementType: 'a', href: '/docs', target: '_blank', rel: 'noopener noreferrer' }),
    ).current;
    const props = buttonProps as Record<string, unknown>;
    expect(props.href).toBe('/docs');
    expect(props.target).toBe('_blank');
    expect(props.rel).toBe('noopener noreferrer');
  });

  it('handles input elements', () => {
    const { buttonProps } = renderHook(() =>
      useButton({ elementType: 'input', isDisabled: true, type: 'submit' }),
    ).current;
    expect(buttonProps.role).toBe('button');
    expect(buttonProps.tabIndex).toBeUndefined();
    expect(buttonProps['aria-disabled']).toBeUndefined();
    expect(buttonProps.disabled).toBe(true);
    expect(buttonProps.type).toBe('submit');
  });

  it('passes aria-disabled through for native buttons', () => {
    const { buttonProps } = renderHook(() => useButton({ 'aria-disabled': 'true' })).current;
    expect(buttonProps['aria-disabled']).toBe('true');
    expect(buttonProps.disabled).toBeUndefined();
  });

  it('passes ARIA, id, data, and form attributes', () => {
    const { buttonProps } = renderHook(() =>
      useButton({
        id: 'save',
        'aria-label': 'Save document',
        'aria-describedby': 'hint',
        'aria-haspopup': 'menu',
        'aria-expanded': true,
        'aria-controls': 'menu',
        'aria-pressed': 'mixed',
        'aria-current': 'page',
        'data-testid': 'save-button',
        type: 'submit',
        form: 'doc',
        formAction: '/save',
        formMethod: 'post',
        formEncType: 'multipart/form-data',
        formNoValidate: true,
        formTarget: '_self',
        name: 'intent',
        value: 'save',
      } as AriaButtonProps),
    ).current;
    expect(buttonProps).toMatchObject({
      id: 'save',
      'aria-label': 'Save document',
      'aria-describedby': 'hint',
      'aria-haspopup': 'menu',
      'aria-expanded': true,
      'aria-controls': 'menu',
      'aria-pressed': 'mixed',
      'aria-current': 'page',
      'data-testid': 'save-button',
      type: 'submit',
      form: 'doc',
      formAction: '/save',
      formMethod: 'post',
      formEncType: 'multipart/form-data',
      formNoValidate: true,
      formTarget: '_self',
      name: 'intent',
      value: 'save',
    });
  });

  it('keeps disabled buttons focusable with allowFocusWhenDisabled', () => {
    const { buttonProps } = renderHook(() =>
      useButton({ elementType: 'div', isDisabled: true, allowFocusWhenDisabled: true }),
    ).current;
    expect(buttonProps.tabIndex).toBe(-1);
  });

  it('activates custom element buttons with the keyboard, pointer, and virtual clicks', async () => {
    const onPress = vi.fn();
    function DivButton(props: AriaButtonProps) {
      const ref = useRef<HTMLDivElement>(null);
      const { buttonProps } = useButton({ ...props, elementType: 'div' }, ref);
      return (
        <div {...(buttonProps as Record<string, unknown>)} ref={ref}>
          Custom
        </div>
      );
    }
    const user = userEvent.setup();
    render(<DivButton onPress={onPress} />);
    const el = screen.getByRole('button', { name: 'Custom' });
    await user.click(el);
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    fireEvent.click(el);
    expect(onPress).toHaveBeenCalledTimes(4);
    expect(onPress.mock.calls.map(([event]) => event.pointerType)).toEqual([
      'mouse',
      'keyboard',
      'keyboard',
      'virtual',
    ]);
  });

  it('calls onClick for keyboard activation of native buttons', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(<Button onClick={onClick}>Native</Button>);
    screen.getByRole('button').focus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    await user.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(3);
  });

  it('submits forms only for submit buttons', async () => {
    const onSubmit = vi.fn((event: Event) => event.preventDefault());
    const user = userEvent.setup();
    render(
      <form onSubmit={onSubmit}>
        <Button>Plain</Button>
        <Button type="submit">Submit</Button>
      </form>,
    );
    await user.click(screen.getByRole('button', { name: 'Plain' }));
    expect(onSubmit).not.toHaveBeenCalled();
    screen.getByRole('button', { name: 'Submit' }).focus();
    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it('does not move focus with preventFocusOnPress', async () => {
    const user = userEvent.setup();
    render(
      <>
        <input aria-label="Editor" />
        <Button preventFocusOnPress>Bold</Button>
      </>,
    );
    const input = screen.getByRole('textbox');
    input.focus();
    await user.click(screen.getByRole('button', { name: 'Bold' }));
    expect(document.activeElement).toBe(input);
  });
});

describe('Button component', () => {
  it('exposes interaction state as data attributes', async () => {
    const user = userEvent.setup();
    render(<Button className="btn">Styled</Button>);
    const button = screen.getByRole('button');
    expect(button).toHaveClass('btn');
    await user.hover(button);
    expect(button).toHaveAttribute('data-hovered');
    await user.unhover(button);
    expect(button).not.toHaveAttribute('data-hovered');
    await user.tab();
    expect(button).toHaveAttribute('data-focused');
    expect(button).toHaveAttribute('data-focus-visible');
    fireEvent.keyDown(button, { key: 'Enter' });
    await act(async () => {});
    expect(button).toHaveAttribute('data-pressed');
    fireEvent.keyUp(button, { key: 'Enter' });
    await act(async () => {});
    expect(button).not.toHaveAttribute('data-pressed');
  });

  it('autofocuses and forwards DOM handlers', () => {
    const onKeyDown = vi.fn();
    render(
      <Button autoFocus onKeyDown={onKeyDown}>
        Auto
      </Button>,
    );
    const button = screen.getByRole('button');
    expect(document.activeElement).toBe(button);
    fireEvent.keyDown(button, { key: 'a' });
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });
});

describe('useLink', () => {
  it('handles defaults', () => {
    const { linkProps } = renderHook(() => useLink({ href: '/a' })).current;
    expect(linkProps.role).toBeUndefined();
    expect(linkProps.tabIndex).toBe(0);
    expect(typeof linkProps.onKeyDown).toBe('function');
    expect(linkProps.href).toBe('/a');
  });

  it('handles custom element types', () => {
    const { linkProps } = renderHook(() => useLink({ elementType: 'span' })).current;
    expect(linkProps.role).toBe('link');
    expect(linkProps.tabIndex).toBe(0);
  });

  it('handles isDisabled', () => {
    const { linkProps } = renderHook(() =>
      useLink({ elementType: 'span', isDisabled: true }),
    ).current;
    expect(linkProps.role).toBe('link');
    expect(linkProps['aria-disabled']).toBe(true);
    expect(linkProps.tabIndex).toBeUndefined();
  });

  it('keeps disabled anchors as links but blocks activation', async () => {
    const onPress = vi.fn();
    const user = userEvent.setup();
    render(
      <Link href="#target" isDisabled onPress={onPress}>
        Disabled
      </Link>,
    );
    const link = screen.getByRole('link', { name: 'Disabled' });
    expect(link).toHaveAttribute('href', '#target');
    expect(link).toHaveAttribute('aria-disabled', 'true');
    expect(fireEvent.click(link, { detail: 1 })).toBe(false);
    await user.click(link);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('passes link DOM attributes, labels, and aria-current', () => {
    render(
      <Link
        href="/file.pdf"
        target="_blank"
        rel="noopener"
        download="file.pdf"
        hrefLang="en"
        ping="/ping"
        referrerPolicy="no-referrer"
        aria-current="page"
        aria-label="Download file"
      >
        File
      </Link>,
    );
    const link = screen.getByRole('link', { name: 'Download file' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener');
    expect(link).toHaveAttribute('download', 'file.pdf');
    expect(link).toHaveAttribute('hreflang', 'en');
    expect(link).toHaveAttribute('ping', '/ping');
    expect(link).toHaveAttribute('referrerpolicy', 'no-referrer');
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(link).toHaveAttribute('data-current');
  });

  it('activates span links with Enter only', async () => {
    const onPress = vi.fn();
    function SpanLink(props: AriaLinkProps) {
      const ref = useRef<HTMLSpanElement>(null);
      const { linkProps } = useLink({ ...props, elementType: 'span' }, ref);
      return (
        <span {...(linkProps as Record<string, unknown>)} ref={ref}>
          Span link
        </span>
      );
    }
    const user = userEvent.setup();
    render(<SpanLink onPress={onPress} />);
    screen.getByRole('link').focus();
    await user.keyboard(' ');
    expect(onPress).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(onPress).toHaveBeenCalledWith(expect.objectContaining({ pointerType: 'keyboard' }));
  });

  it('routes Enter and clicks through the router but not modified or external links', async () => {
    const navigate = vi.fn();
    const user = userEvent.setup();
    render(
      <RouterProvider navigate={navigate}>
        <Link href="/inbox">Inbox</Link>
        <Link href="/new-tab" target="_blank">
          New tab
        </Link>
        <Link href="https://example.com/">External</Link>
        <Link href="/report.csv" download>
          Report
        </Link>
      </RouterProvider>,
    );
    const inbox = screen.getByRole('link', { name: 'Inbox' });
    inbox.focus();
    await user.keyboard('{Enter}');
    expect(navigate).toHaveBeenCalledWith('/inbox', undefined);

    const prevent = (event: Event) => event.preventDefault();
    document.addEventListener('click', prevent);
    for (const modifier of ['metaKey', 'ctrlKey', 'altKey', 'shiftKey']) {
      fireEvent.click(inbox, { detail: 1, [modifier]: true });
    }
    fireEvent.click(screen.getByRole('link', { name: 'New tab' }), { detail: 1 });
    fireEvent.click(screen.getByRole('link', { name: 'External' }), { detail: 1 });
    fireEvent.click(screen.getByRole('link', { name: 'Report' }), { detail: 1 });
    document.removeEventListener('click', prevent);
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('does not navigate when an onClick handler prevents the click', async () => {
    const navigate = vi.fn();
    const user = userEvent.setup();
    render(
      <RouterProvider navigate={navigate}>
        <Link href="/inbox" onClick={(event) => event.preventDefault()}>
          Inbox
        </Link>
      </RouterProvider>,
    );
    await user.click(screen.getByRole('link'));
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('useToggleButton', () => {
  it('supports controlled selection', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <ToggleButton isSelected={false} onChange={onChange}>
        Bold
      </ToggleButton>,
    );
    const button = screen.getByRole('button');
    await user.click(button);
    expect(onChange).toHaveBeenCalledWith(true);
    expect(button).toHaveAttribute('aria-pressed', 'false');
    rerender(
      <ToggleButton isSelected onChange={onChange}>
        Bold
      </ToggleButton>,
    );
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveAttribute('data-selected');
  });

  it('accepts a React Aria style toggle state', async () => {
    const user = userEvent.setup();
    function StateToggle() {
      const [isSelected, setSelected] = useState(false);
      const state = { isSelected, setSelected, toggle: () => setSelected((value) => !value) };
      const ref = useRef<HTMLButtonElement>(null);
      const { buttonProps, isDisabled } = useToggleButton({}, state, ref);
      return (
        <button {...buttonProps} ref={ref} data-disabled={isDisabled || undefined}>
          Italic
        </button>
      );
    }
    render(<StateToggle />);
    const button = screen.getByRole('button');
    await user.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    button.focus();
    await user.keyboard(' ');
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  it('does not toggle while disabled', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <ToggleButton isDisabled onChange={onChange}>
        Bold
      </ToggleButton>,
    );
    await user.click(screen.getByRole('button'));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('button')).toBeDisabled();
  });
});
