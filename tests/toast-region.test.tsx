/*
 * Portions ported from React Aria's useToast tests and React Aria Components' Toast tests.
 * Copyright 2023 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { act, fireEvent, render, screen, within } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'preact/hooks';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastRegion, type ToastItem } from '../src/components/Toast';
import { resetInteractionModality } from '../src/overlays/focusUtils';
import { useToast, type QueuedToastLike } from '../src/toast/useToast';
import { useToastRegion } from '../src/toast/useToastRegion';

function Example(props: { timeout?: number; 'aria-label'?: string }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const count = useRef(0);
  return (
    <>
      <ToastRegion
        aria-label={props['aria-label']}
        onDismiss={(id) => setItems((current) => current.filter((toast) => toast.id !== id))}
        toasts={items}
      />
      <button
        onClick={() => {
          const n = ++count.current;
          // Newest toasts first, like React Stately's ToastQueue.
          setItems((current) => [
            {
              id: `toast-${n}`,
              title: `Toast ${n}`,
              description: 'Description',
              timeout: props.timeout,
            },
            ...current,
          ]);
        }}
        type="button"
      >
        Toast
      </button>
    </>
  );
}

function setup() {
  return userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
}

describe('Toast region (React Aria Components parity)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    act(() => {
      vi.runAllTimers();
    });
    vi.useRealTimers();
    resetInteractionModality();
  });

  it('should trigger a toast', async () => {
    const user = setup();
    render(<Example />);
    const button = screen.getByRole('button');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    await user.click(button);

    const region = screen.getByRole('region');
    expect(region).toHaveAttribute('aria-label', 'Notifications (1)');

    const toast = screen.getByRole('alertdialog');
    expect(document.getElementById(toast.getAttribute('aria-labelledby')!)).toHaveTextContent(
      'Toast 1',
    );
    expect(document.getElementById(toast.getAttribute('aria-describedby')!)).toHaveTextContent(
      'Description',
    );
    expect(toast).toHaveAttribute('aria-modal', 'false');
    const alert = within(toast).getByRole('alert');
    expect(alert).not.toHaveAttribute('aria-hidden');

    const close = within(toast).getByRole('button');
    expect(close).toHaveAttribute('aria-label', 'Close notification');
    await user.click(close);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('removes a toast via timeout', async () => {
    const user = setup();
    render(<Example timeout={5000} />);
    await user.click(screen.getByRole('button'));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('pauses timers when hovering', async () => {
    const user = setup();
    render(<Example timeout={5000} />);
    await user.click(screen.getByRole('button'));
    const toast = screen.getByRole('alertdialog');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    await user.hover(toast);
    act(() => {
      vi.advanceTimersByTime(7000);
    });
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    await user.unhover(toast);
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    // The paused timer keeps its remaining time (4s) rather than restarting.
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('pauses timers when focusing', async () => {
    const user = setup();
    render(<Example timeout={5000} />);
    await user.click(screen.getByRole('button'));
    const toast = screen.getByRole('alertdialog');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    act(() => within(toast).getByRole('button').focus());
    act(() => {
      vi.advanceTimersByTime(7000);
    });
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    act(() => screen.getByRole('button', { name: 'Toast' }).focus());
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('can focus toast region using F6', async () => {
    const user = setup();
    render(<Example timeout={5000} />);
    const button = screen.getByRole('button');
    await user.click(button);
    expect(document.activeElement).toBe(button);
    await user.keyboard('{F6}');
    expect(document.activeElement).toBe(screen.getByRole('region'));
  });

  it('can focus a custom-labelled toast region using F6', async () => {
    const user = setup();
    render(<Example aria-label="Toasts" />);
    const button = screen.getByRole('button');
    await user.click(button);
    expect(screen.getByRole('region')).toHaveAttribute('aria-label', 'Toasts');
    await user.keyboard('{F6}');
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Toasts' }));
  });

  it('should restore focus when a toast exits', async () => {
    const user = setup();
    render(<Example />);
    const button = screen.getByRole('button');
    await user.click(button);
    const close = within(screen.getByRole('alertdialog')).getByRole('button');
    await user.click(close);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(button).toHaveFocus();
  });

  it('should restore focus when removing with the mouse', async () => {
    const user = setup();
    render(<Example />);
    const button = screen.getByRole('button');
    await user.click(button);
    await user.click(button);

    let close = within(screen.getAllByRole('alertdialog')[0]!).getByRole('button');
    await user.click(close);
    expect(document.activeElement).toBe(button);

    close = within(screen.getAllByRole('alertdialog')[0]!).getByRole('button');
    await user.click(close);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('should move focus to remaining toast when a toast exits and there are more', async () => {
    const user = setup();
    render(<Example />);
    const button = screen.getByRole('button', { name: 'Toast' });

    await user.tab();
    await user.keyboard('{Enter}');
    await user.keyboard('{Enter}');

    let toast = screen.getAllByRole('alertdialog')[0]!;
    let close = within(toast).getByRole('button');
    await user.keyboard('{F6}');
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(close);
    await user.keyboard('{Enter}');

    toast = screen.getByRole('alertdialog');
    expect(document.activeElement).toBe(toast);

    close = within(toast).getByRole('button');
    await user.tab();
    expect(document.activeElement).toBe(close);
    await user.keyboard('{Enter}');

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('should move focus from the last toast to the remaining toast when the last toast is closed', async () => {
    const user = setup();
    render(<Example />);
    const button = screen.getByRole('button', { name: 'Toast' });

    await user.tab();
    await user.keyboard('{Enter}');
    await user.keyboard('{Enter}');

    // Focus the older (second) toast's close button.
    const toasts = screen.getAllByRole('alertdialog');
    const close = within(toasts[1]!).getByRole('button');
    await user.keyboard('{F6}');
    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(close);
    await user.keyboard('{Enter}');

    expect(document.activeElement).toBe(screen.getByRole('alertdialog'));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Toast 2');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('does not steal focus back when the user moved focus elsewhere', async () => {
    const user = setup();
    render(
      <>
        <Example timeout={5000} />
        <input aria-label="Elsewhere" />
      </>,
    );
    await user.click(screen.getByRole('button', { name: 'Toast' }));
    act(() => within(screen.getByRole('alertdialog')).getByRole('button').focus());
    const input = screen.getByRole('textbox', { name: 'Elsewhere' });
    act(() => input.focus());
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(input).toHaveFocus();
  });

  it('is a top layer region excluded from outside-press dismissal', async () => {
    const user = setup();
    render(<Example />);
    await user.click(screen.getByRole('button'));
    expect(screen.getByRole('region')).toHaveAttribute('data-preact-a11y-top-layer', 'true');
  });
});

describe('useToast / useToastRegion with a toast state (React Aria signature)', () => {
  afterEach(() => vi.useRealTimers());

  function StateToast(props: { toast: QueuedToastLike; state: { close(key: string): void } }) {
    const ref = useRef<HTMLDivElement>(null);
    const { toastProps, contentProps, titleProps, closeButtonProps } = useToast(
      { toast: props.toast },
      props.state,
      ref,
    );
    return (
      <div {...toastProps} ref={ref}>
        <div {...contentProps}>
          <div {...titleProps}>{props.toast.key}</div>
        </div>
        <button {...closeButtonProps} />
      </div>
    );
  }

  it('handles defaults and closes via state.close(key)', () => {
    const close = vi.fn();
    render(<StateToast state={{ close }} toast={{ key: 'one' }} />);
    const toast = screen.getByRole('alertdialog', { name: 'one' });
    expect(within(toast).getByRole('alert')).toBeInTheDocument();
    fireEvent.click(within(toast).getByRole('button', { name: 'Close notification' }));
    expect(close).toHaveBeenCalledWith('one');
  });

  it('drives an external timer: reset on mount, pause on unmount', () => {
    const timer = { reset: vi.fn(), pause: vi.fn(), resume: vi.fn() };
    const { unmount } = render(
      <StateToast state={{ close: vi.fn() }} toast={{ key: 'one', timeout: 3000, timer }} />,
    );
    expect(timer.reset).toHaveBeenCalledWith(3000);
    // Preact 11 defers effect cleanups on unmount; act flushes them.
    act(() => {
      unmount();
    });
    expect(timer.pause).toHaveBeenCalled();
  });

  it('pauses and resumes all toasts while the region is hovered or focused', () => {
    const state = {
      visibleToasts: [{ key: 'a' }, { key: 'b' }],
      pauseAll: vi.fn(),
      resumeAll: vi.fn(),
      close: vi.fn(),
    };
    function Region() {
      const ref = useRef<HTMLDivElement>(null);
      const { regionProps } = useToastRegion({}, state, ref);
      return (
        <div {...regionProps} ref={ref}>
          {state.visibleToasts.map((toast) => (
            <StateToast key={toast.key} state={state} toast={toast} />
          ))}
        </div>
      );
    }
    render(<Region />);
    const region = screen.getByRole('region', { name: 'Notifications (2)' });
    expect(state.resumeAll).toHaveBeenCalledTimes(1);

    fireEvent.pointerEnter(region, { pointerType: 'mouse' });
    expect(state.pauseAll).toHaveBeenCalledTimes(1);
    fireEvent.pointerLeave(region, { pointerType: 'mouse' });
    expect(state.resumeAll).toHaveBeenCalledTimes(2);

    act(() => screen.getByRole('alertdialog', { name: 'a' }).focus());
    expect(state.pauseAll).toHaveBeenCalledTimes(2);
    act(() => screen.getByRole('alertdialog', { name: 'a' }).blur());
    expect(state.resumeAll).toHaveBeenCalledTimes(3);

    // Touch does not count as hover.
    fireEvent.pointerEnter(region, { pointerType: 'touch' });
    expect(state.pauseAll).toHaveBeenCalledTimes(2);
  });

  it('hides live content until after mount so screen readers announce it', () => {
    const seen: Array<string | null> = [];
    function Probe() {
      const ref = useRef<HTMLDivElement>(null);
      const { contentProps } = useToast({ id: 'x', onClose() {} }, ref);
      seen.push((contentProps['aria-hidden'] as string | undefined) ?? null);
      return <div {...contentProps} ref={ref} />;
    }
    render(<Probe />);
    expect(seen[0]).toBe('true');
    expect(seen[seen.length - 1]).toBeNull();
  });
});
