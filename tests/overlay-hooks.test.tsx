/*
 * Portions ported from React Aria's useOverlay, useModalOverlay, usePreventScroll,
 * useOverlayTrigger, usePopover, DismissButton and Overlay tests.
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { act, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DismissButton } from '../src/overlays/DismissButton';
import { Overlay } from '../src/overlays/Overlay';
import { useModal, OverlayProvider } from '../src/overlays/useModal';
import { useModalOverlay } from '../src/overlays/useModalOverlay';
import { useOverlay, type AriaOverlayProps } from '../src/overlays/useOverlay';
import { useOverlayPosition } from '../src/overlays/useOverlayPosition';
import { useOverlayTrigger } from '../src/overlays/useOverlayTrigger';
import { usePopover } from '../src/overlays/usePopover';
import { usePreventScroll } from '../src/overlays/usePreventScroll';
import { mergeProps } from '../src/utils/mergeProps';

function useOverlayTriggerState(props: {
  isOpen?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
}) {
  const [uncontrolled, setUncontrolled] = useState(props.defaultOpen ?? false);
  const isOpen = props.isOpen ?? uncontrolled;
  const setOpen = (next: boolean) => {
    if (props.isOpen === undefined) setUncontrolled(next);
    props.onOpenChange?.(next);
  };
  return {
    isOpen,
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!isOpen),
  };
}

function Example(
  props: AriaOverlayProps & { children?: ComponentChildren; 'data-testid'?: string },
) {
  const ref = useRef<HTMLDivElement>(null);
  const { overlayProps, underlayProps } = useOverlay(props, ref);
  return (
    <div {...underlayProps}>
      <div ref={ref} {...overlayProps} data-testid={props['data-testid'] || 'test'}>
        {props.children}
      </div>
    </div>
  );
}

function pressOutside(element: Element = document.body) {
  fireEvent.pointerDown(element, { button: 0, pointerId: 1 });
  fireEvent.pointerUp(element, { button: 0, pointerId: 1 });
  fireEvent.click(element);
}

describe('useOverlay', () => {
  it('should hide the overlay when clicking outside if isDismissable is true', () => {
    const onClose = vi.fn();
    render(<Example isDismissable isOpen onClose={onClose} />);
    pressOutside();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('should hide the overlay when clicking outside if shouldCloseOnInteractOutside returns true', () => {
    const onClose = vi.fn();
    render(
      <Example
        isDismissable
        isOpen
        onClose={onClose}
        shouldCloseOnInteractOutside={(target) => target === document.body}
      />,
    );
    pressOutside();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('should not hide the overlay when clicking outside if shouldCloseOnInteractOutside returns false', () => {
    const onClose = vi.fn();
    render(
      <Example
        isDismissable
        isOpen
        onClose={onClose}
        shouldCloseOnInteractOutside={(target) => target !== document.body}
      />,
    );
    pressOutside();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('should not hide the overlay when clicking outside if isDismissable is false', () => {
    const onClose = vi.fn();
    render(<Example isDismissable={false} isOpen onClose={onClose} />);
    pressOutside();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('should not hide the overlay when it is closed', () => {
    const onClose = vi.fn();
    render(<Example isDismissable isOpen={false} onClose={onClose} />);
    pressOutside();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('should only hide the top-most overlay', () => {
    const onCloseFirst = vi.fn();
    const onCloseSecond = vi.fn();
    render(<Example isDismissable isOpen onClose={onCloseFirst} />);
    const second = render(<Example isDismissable isOpen onClose={onCloseSecond} />);

    pressOutside();
    expect(onCloseSecond).toHaveBeenCalledTimes(1);
    expect(onCloseFirst).not.toHaveBeenCalled();

    // Preact 11 defers effect cleanups on unmount; act flushes them.
    act(() => {
      second.unmount();
    });
    pressOutside();
    expect(onCloseFirst).toHaveBeenCalledTimes(1);
  });

  it('does not close a parent overlay when pressing inside a nested overlay', () => {
    const onCloseParent = vi.fn();
    const onCloseChild = vi.fn();
    render(
      <Example data-testid="parent" isDismissable isOpen onClose={onCloseParent}>
        parent
      </Example>,
    );
    const child = render(
      <Example data-testid="child" isDismissable isOpen onClose={onCloseChild}>
        <button>Inside child</button>
      </Example>,
    );
    pressOutside(child.getByRole('button', { name: 'Inside child' }));
    expect(onCloseChild).not.toHaveBeenCalled();
    expect(onCloseParent).not.toHaveBeenCalled();

    // Pressing inside the parent (outside the child) only closes the child.
    pressOutside(screen.getByTestId('parent'));
    expect(onCloseChild).toHaveBeenCalledTimes(1);
    expect(onCloseParent).not.toHaveBeenCalled();
  });

  it('ignores presses that start inside and end outside', () => {
    const onClose = vi.fn();
    render(<Example isDismissable isOpen onClose={onClose} />);
    fireEvent.pointerDown(screen.getByTestId('test'), { button: 0 });
    fireEvent.click(document.body);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('ignores secondary button presses outside', () => {
    const onClose = vi.fn();
    render(<Example isDismissable isOpen onClose={onClose} />);
    fireEvent.pointerDown(document.body, { button: 2 });
    fireEvent.click(document.body, { button: 2 });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('ignores presses inside a top layer element such as a toast region', () => {
    const onClose = vi.fn();
    render(
      <div>
        <div data-preact-a11y-top-layer="">
          <button>Toast action</button>
        </div>
        <Example isDismissable isOpen onClose={onClose} />
      </div>,
    );
    pressOutside(screen.getByRole('button', { name: 'Toast action' }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('prevents the outside press from reaching the outside element', () => {
    const onClose = vi.fn();
    const onOutsideClick = vi.fn();
    render(
      <div>
        <button onClick={onOutsideClick}>Outside</button>
        <Example isDismissable isOpen onClose={onClose} />
      </div>,
    );
    pressOutside(screen.getByRole('button', { name: 'Outside' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onOutsideClick).not.toHaveBeenCalled();
  });

  it('should hide the overlay when pressing the escape key', () => {
    const onClose = vi.fn();
    render(<Example isOpen onClose={onClose} />);
    fireEvent.keyDown(screen.getByTestId('test'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('should still hide the overlay when pressing the escape key if isDismissable is false', () => {
    const onClose = vi.fn();
    render(<Example isDismissable={false} isOpen onClose={onClose} />);
    fireEvent.keyDown(screen.getByTestId('test'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not close on Escape when isKeyboardDismissDisabled, and lets the event propagate', () => {
    const onClose = vi.fn();
    const onParentKeyDown = vi.fn();
    render(
      <div onKeyDown={onParentKeyDown}>
        <Example isKeyboardDismissDisabled isOpen onClose={onClose} />
      </div>,
    );
    fireEvent.keyDown(screen.getByTestId('test'), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    expect(onParentKeyDown).toHaveBeenCalledTimes(1);
  });

  it('stops Escape from propagating to parents when it closes the overlay', () => {
    const onClose = vi.fn();
    const onParentKeyDown = vi.fn();
    render(
      <div onKeyDown={onParentKeyDown}>
        <Example isOpen onClose={onClose} />
      </div>,
    );
    fireEvent.keyDown(screen.getByTestId('test'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onParentKeyDown).not.toHaveBeenCalled();
  });

  it('only closes the top-most overlay on Escape', () => {
    const onCloseFirst = vi.fn();
    const onCloseSecond = vi.fn();
    render(<Example data-testid="first" isOpen onClose={onCloseFirst} />);
    render(<Example data-testid="second" isOpen onClose={onCloseSecond} />);
    fireEvent.keyDown(screen.getByTestId('first'), { key: 'Escape' });
    expect(onCloseFirst).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByTestId('second'), { key: 'Escape' });
    expect(onCloseSecond).toHaveBeenCalledTimes(1);
  });

  it('closes on blur when shouldCloseOnBlur is set and focus moves outside', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <div>
        <button>Outside</button>
        <Example isOpen onClose={onClose} shouldCloseOnBlur>
          <button>Inside</button>
          <button>Inside two</button>
        </Example>
      </div>,
    );
    act(() => screen.getByRole('button', { name: 'Inside' }).focus());
    await user.tab();
    expect(onClose).not.toHaveBeenCalled();
    act(() => screen.getByRole('button', { name: 'Outside' }).focus());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not close on blur when focus is lost to the body', () => {
    const onClose = vi.fn();
    render(
      <Example isOpen onClose={onClose} shouldCloseOnBlur>
        <button>Inside</button>
      </Example>,
    );
    const inside = screen.getByRole('button', { name: 'Inside' });
    act(() => inside.focus());
    act(() => inside.blur());
    expect(onClose).not.toHaveBeenCalled();
  });

  it('respects shouldCloseOnInteractOutside for blur', () => {
    const onClose = vi.fn();
    render(
      <div>
        <button>Allowed</button>
        <Example
          isOpen
          onClose={onClose}
          shouldCloseOnBlur
          shouldCloseOnInteractOutside={(element) => element.textContent !== 'Allowed'}
        >
          <button>Inside</button>
        </Example>
      </div>,
    );
    act(() => screen.getByRole('button', { name: 'Inside' }).focus());
    act(() => screen.getByRole('button', { name: 'Allowed' }).focus());
    expect(onClose).not.toHaveBeenCalled();
  });
});

function ModalOverlayExample(props: {
  isOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  isDismissable?: boolean;
  isEntering?: boolean;
  shouldCloseOnInteractOutside?: (element: Element) => boolean;
  children?: ComponentChildren;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const state = useOverlayTriggerState(props);
  const { modalProps, underlayProps } = useModalOverlay(props, state, ref);
  return (
    <div {...underlayProps} data-testid="underlay">
      <div ref={ref} {...modalProps} data-testid="modal">
        {props.children}
      </div>
    </div>
  );
}

describe('useModalOverlay', () => {
  it('should hide the overlay when clicking outside if shouldCloseOnInteractOutside returns true', () => {
    const onOpenChange = vi.fn();
    render(
      <ModalOverlayExample
        isDismissable
        isOpen
        onOpenChange={onOpenChange}
        shouldCloseOnInteractOutside={(target) => target === document.body}
      />,
    );
    pressOutside();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('should not hide the overlay when clicking outside if shouldCloseOnInteractOutside returns false', () => {
    const onOpenChange = vi.fn();
    render(
      <ModalOverlayExample
        isDismissable
        isOpen
        onOpenChange={onOpenChange}
        shouldCloseOnInteractOutside={(target) => target !== document.body}
      />,
    );
    pressOutside();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('hides outside content, prevents scroll, and restores on close', () => {
    const { rerender } = render(
      <div>
        <p>Background</p>
        <ModalOverlayExample isOpen>Content</ModalOverlayExample>
      </div>,
    );
    expect(screen.getByText('Background')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('modal')).not.toHaveAttribute('aria-hidden');
    expect(document.documentElement).toHaveStyle('overflow: hidden');
    expect(screen.getByTestId('modal')).toHaveAttribute('data-ismodal', 'true');

    rerender(
      <div>
        <p>Background</p>
        <ModalOverlayExample isOpen={false}>Content</ModalOverlayExample>
      </div>,
    );
    expect(screen.getByText('Background')).not.toHaveAttribute('aria-hidden');
    expect(document.documentElement).not.toHaveStyle('overflow: hidden');
  });

  it('does not hide outside content while entering', () => {
    const { rerender } = render(
      <div>
        <p>Background</p>
        <ModalOverlayExample isEntering isOpen />
      </div>,
    );
    expect(screen.getByText('Background')).not.toHaveAttribute('aria-hidden');
    rerender(
      <div>
        <p>Background</p>
        <ModalOverlayExample isOpen />
      </div>,
    );
    expect(screen.getByText('Background')).toHaveAttribute('aria-hidden', 'true');
  });

  it('requests focus containment from the enclosing Overlay', () => {
    const outside = document.createElement('button');
    outside.textContent = 'Outside';
    document.body.append(outside);
    render(
      <Overlay>
        <ModalOverlayExample isOpen>
          <button>Inside</button>
        </ModalOverlayExample>
      </Overlay>,
    );
    const inside = screen.getByRole('button', { name: 'Inside' });
    act(() => inside.focus());
    act(() => outside.focus());
    expect(inside).toHaveFocus();
    outside.remove();
  });
});

function PreventScrollExample(props: { isDisabled?: boolean }) {
  usePreventScroll(props);
  return <div />;
}

describe('usePreventScroll', () => {
  afterEach(() => vi.restoreAllMocks());

  it('should set overflow: hidden on the root on mount and remove on unmount', () => {
    expect(document.documentElement).not.toHaveStyle('overflow: hidden');
    const res = render(<PreventScrollExample />);
    expect(document.documentElement).toHaveStyle('overflow: hidden');
    res.unmount();
    expect(document.documentElement).not.toHaveStyle('overflow: hidden');
  });

  it('should work with nested modals', () => {
    const one = render(<PreventScrollExample />);
    const two = render(<PreventScrollExample />);
    expect(document.documentElement).toHaveStyle('overflow: hidden');
    two.unmount();
    expect(document.documentElement).toHaveStyle('overflow: hidden');
    one.unmount();
    expect(document.documentElement).not.toHaveStyle('overflow: hidden');
  });

  it('should work with nested/multiple modals regardless of unmount order', () => {
    const one = render(<PreventScrollExample />);
    const two = render(<PreventScrollExample />);
    one.unmount();
    expect(document.documentElement).toHaveStyle('overflow: hidden');
    two.unmount();
    expect(document.documentElement).not.toHaveStyle('overflow: hidden');
  });

  it('should remove overflow: hidden when isDisabled option is true', () => {
    const res = render(<PreventScrollExample />);
    expect(document.documentElement).toHaveStyle('overflow: hidden');
    res.rerender(<PreventScrollExample isDisabled />);
    expect(document.documentElement).not.toHaveStyle('overflow: hidden');
  });

  it('restores a pre-existing overflow style', () => {
    document.documentElement.style.overflow = 'scroll';
    const res = render(<PreventScrollExample />);
    expect(document.documentElement.style.overflow).toBe('hidden');
    res.unmount();
    expect(document.documentElement.style.overflow).toBe('scroll');
    document.documentElement.style.overflow = '';
  });

  it('reserves the scrollbar gutter so content does not shift', () => {
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1024);
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1009);
    const res = render(<PreventScrollExample />);
    const style = document.documentElement.style;
    const supportsGutter = 'scrollbarGutter' in (style as object);
    if (supportsGutter) {
      expect(style.getPropertyValue('scrollbar-gutter')).toBe('stable');
    } else {
      expect(style.paddingRight).toBe('15px');
    }
    res.unmount();
    expect(style.getPropertyValue('scrollbar-gutter')).toBe('');
    expect(style.paddingRight).toBe('');
  });

  it('prevents touch scrolling outside scrollable regions on iOS', () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('iPhone');
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
    );
    const res = render(
      <div>
        <PreventScrollExample />
        <p>Page content</p>
      </div>,
    );
    expect(document.documentElement).toHaveStyle('overflow: hidden');
    expect(document.head.querySelector('style')?.textContent).toContain(
      'overscroll-behavior: contain',
    );

    const target = screen.getByText('Page content');
    fireEvent.touchStart(target, { touches: [{ identifier: 1 }] });
    const touchMove = new TouchEvent('touchmove', {
      bubbles: true,
      cancelable: true,
      touches: [] as unknown as Touch[],
    });
    target.dispatchEvent(touchMove);
    expect(touchMove.defaultPrevented).toBe(true);

    res.unmount();
    expect(document.documentElement).not.toHaveStyle('overflow: hidden');
    expect(document.head.textContent ?? '').not.toContain('overscroll-behavior');
  });
});

function TriggerExample(props: {
  isOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  'data-testid'?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const state = useOverlayTriggerState(props);
  useOverlayTrigger({ type: 'dialog' }, state, ref);
  useOverlayPosition({ targetRef: ref, overlayRef });
  return <div data-testid={props['data-testid'] || 'test'} ref={ref} />;
}

describe('useOverlayTrigger', () => {
  it('should close the overlay when the trigger scrolls with useOverlayPosition for backward compatibility', () => {
    const onOpenChange = vi.fn();
    render(
      <div data-testid="scrollable">
        <TriggerExample isOpen onOpenChange={onOpenChange} />
      </div>,
    );
    fireEvent.scroll(screen.getByTestId('scrollable'));
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('should not close the overlay when an adjacent scrollable region scrolls', () => {
    const onOpenChange = vi.fn();
    render(
      <div>
        <TriggerExample isOpen onOpenChange={onOpenChange} />
        <div data-testid="scrollable">test</div>
      </div>,
    );
    fireEvent.scroll(screen.getByTestId('scrollable'));
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('should close the overlay when the body scrolls', () => {
    const onOpenChange = vi.fn();
    render(<TriggerExample isOpen onOpenChange={onOpenChange} />);
    fireEvent.scroll(document.body);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('sets aria-haspopup only for menus and listboxes and links aria-controls when open', () => {
    function Trigger(props: { type: 'dialog' | 'menu' | 'listbox' | 'grid'; isOpen: boolean }) {
      const { triggerProps, overlayProps } = useOverlayTrigger({
        type: props.type,
        isOpen: props.isOpen,
        onOpenChange: () => {},
      });
      return (
        <>
          <button {...triggerProps}>{props.type}</button>
          {props.isOpen && <div {...overlayProps} data-testid={`${props.type}-overlay`} />}
        </>
      );
    }
    render(
      <>
        <Trigger isOpen type="dialog" />
        <Trigger isOpen={false} type="menu" />
        <Trigger isOpen type="listbox" />
        <Trigger isOpen type="grid" />
      </>,
    );
    expect(screen.getByRole('button', { name: 'dialog' })).not.toHaveAttribute('aria-haspopup');
    expect(screen.getByRole('button', { name: 'menu' })).toHaveAttribute('aria-haspopup', 'true');
    expect(screen.getByRole('button', { name: 'menu' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: 'menu' })).not.toHaveAttribute('aria-controls');
    expect(screen.getByRole('button', { name: 'listbox' })).toHaveAttribute(
      'aria-haspopup',
      'listbox',
    );
    expect(screen.getByRole('button', { name: 'grid' })).toHaveAttribute(
      'aria-controls',
      screen.getByTestId('grid-overlay').id,
    );
  });

  it('toggles through the state object and respects isDisabled', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    function Trigger(props: { isDisabled?: boolean }) {
      const state = useOverlayTriggerState({ onOpenChange });
      const { triggerProps } = useOverlayTrigger(
        { type: 'menu', isDisabled: props.isDisabled },
        state,
      );
      return <button {...triggerProps}>Menu</button>;
    }
    const { rerender } = render(<Trigger />);
    const button = screen.getByRole('button', { name: 'Menu' });
    await user.click(button);
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    await user.click(button);
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    rerender(<Trigger isDisabled />);
    expect(button).toBeDisabled();
  });
});

function PopoverExample(props: {
  isOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  isNonModal?: boolean;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const state = useOverlayTriggerState(props);
  useOverlayTrigger({ type: 'listbox' }, state, triggerRef);
  const { popoverProps, underlayProps } = usePopover(
    { triggerRef, popoverRef, isNonModal: props.isNonModal },
    state,
  );
  return (
    <div>
      <p>Background</p>
      <button ref={triggerRef}>Trigger</button>
      {state.isOpen && !props.isNonModal && <div {...underlayProps} data-testid="underlay" />}
      {state.isOpen && (
        <div {...popoverProps} data-testid="popover" ref={popoverRef}>
          <button>Inside</button>
        </div>
      )}
    </div>
  );
}

describe('usePopover', () => {
  it('should not close a modal popover on scroll', () => {
    const onOpenChange = vi.fn();
    render(<PopoverExample isOpen onOpenChange={onOpenChange} />);
    fireEvent.scroll(document.body);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('closes a non-modal popover when the trigger scrolls', () => {
    const onOpenChange = vi.fn();
    render(<PopoverExample isNonModal isOpen onOpenChange={onOpenChange} />);
    fireEvent.scroll(document.body);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('hides outside content and locks scroll for modal popovers only', () => {
    const { unmount } = render(<PopoverExample isOpen />);
    expect(screen.getByText('Background')).toHaveAttribute('aria-hidden', 'true');
    expect(document.documentElement).toHaveStyle('overflow: hidden');
    unmount();
    expect(document.documentElement).not.toHaveStyle('overflow: hidden');

    render(<PopoverExample isNonModal isOpen />);
    expect(screen.getByText('Background')).not.toHaveAttribute('aria-hidden');
    expect(document.documentElement).not.toHaveStyle('overflow: hidden');
  });

  it('dismisses a modal popover on outside press but not on trigger press', () => {
    const onOpenChange = vi.fn();
    render(<PopoverExample isOpen onOpenChange={onOpenChange} />);
    // The trigger is hidden from assistive technology while a modal popover is open.
    expect(screen.getByText('Trigger')).toHaveAttribute('aria-hidden', 'true');
    pressOutside(screen.getByText('Trigger'));
    expect(onOpenChange).not.toHaveBeenCalled();
    pressOutside(screen.getByTestId('underlay'));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('closes when focus moves outside (shouldCloseOnBlur) and on Escape', () => {
    const onOpenChange = vi.fn();
    render(<PopoverExample isNonModal isOpen onOpenChange={onOpenChange} />);
    const inside = screen.getByRole('button', { name: 'Inside' });
    act(() => inside.focus());
    fireEvent.keyDown(inside, { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    // Moving focus back to the trigger does not close (the trigger toggles the popover itself).
    act(() => screen.getByRole('button', { name: 'Trigger' }).focus());
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    act(() => inside.focus());
    const outside = document.createElement('button');
    document.body.append(outside);
    act(() => outside.focus());
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    outside.remove();
  });

  it('positions the popover and exposes placement', async () => {
    render(<PopoverExample isOpen />);
    const popover = screen.getByTestId('popover');
    await waitFor(() => expect(popover).toHaveAttribute('data-placement', 'bottom'));
    expect(popover).toHaveStyle({ position: 'absolute', zIndex: '100000' });
  });
});

describe('DismissButton', () => {
  it('should have a default label', () => {
    render(<DismissButton />);
    const button = screen.getByRole('button', { name: 'Dismiss' });
    expect(button).toHaveAttribute('tabindex', '-1');
  });

  it('should accept an aria-label', () => {
    render(<DismissButton aria-label="Close dialog" />);
    expect(screen.getByRole('button', { name: 'Close dialog' })).toBeInTheDocument();
  });

  it('should accept aria-labelledby', () => {
    render(
      <>
        <span id="label">Close me</span>
        <DismissButton aria-labelledby="label" />
      </>,
    );
    expect(screen.getByRole('button', { name: 'Close me' })).toBeInTheDocument();
  });

  it('calls onDismiss when activated', () => {
    const onDismiss = vi.fn();
    render(<DismissButton label="Close" onDismiss={onDismiss} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('Overlay and useModal', () => {
  it('renders nothing into the provider when no container is available', () => {
    function ModalContent() {
      const { modalProps } = useModal();
      return <div {...modalProps}>Inside</div>;
    }
    render(
      <OverlayProvider data-testid="app">
        <ModalContent />
      </OverlayProvider>,
    );
    // A modal directly inside the provider does not hide the provider itself.
    expect(screen.getByTestId('app')).not.toHaveAttribute('aria-hidden');
    expect(screen.getByText('Inside')).toHaveAttribute('data-ismodal', 'true');
  });

  it('restores focus to a custom target via restoreFocus', async () => {
    const target = document.createElement('button');
    target.textContent = 'Restore here';
    document.body.append(target);
    const trigger = document.createElement('button');
    document.body.append(trigger);
    trigger.focus();
    const ref = { current: target };
    const view = render(
      <Overlay restoreFocus={ref}>
        <button>Inside</button>
      </Overlay>,
    );
    const inside = await screen.findByRole('button', { name: 'Inside' });
    act(() => inside.focus());
    view.unmount();
    await waitFor(() => expect(target).toHaveFocus());
    target.remove();
    trigger.remove();
  });

  it('uses mergeProps-compatible overlay props', () => {
    const onKeyDown = vi.fn();
    const onClose = vi.fn();
    function Merged() {
      const ref = useRef<HTMLDivElement>(null);
      const { overlayProps } = useOverlay({ isOpen: true, onClose }, ref);
      return <div {...mergeProps(overlayProps, { onKeyDown })} data-testid="merged" ref={ref} />;
    }
    render(<Merged />);
    fireEvent.keyDown(screen.getByTestId('merged'), { key: 'Escape' });
    expect(onKeyDown).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
