/*
 * Portions ported from React Aria's useDialog tests.
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { act, render } from '@testing-library/preact';
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDialog, type AriaDialogProps } from '../src/dialog/useDialog';

type ExampleProps = AriaDialogProps & {
  showTitle?: boolean;
  children?: ComponentChildren;
  onBlur?: () => void;
};

function Example(props: ExampleProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { dialogProps, titleProps } = useDialog(props, ref);
  return (
    <div onBlur={props.onBlur}>
      <div ref={ref} {...dialogProps} data-testid="test">
        {props.showTitle && <h2 {...titleProps}>Title</h2>}
        {props.children}
      </div>
    </div>
  );
}

/** jsdom ignores the autoFocus attribute in Preact, so focus from a layout effect instead. */
function AutoFocusInput() {
  const ref = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => ref.current?.focus(), []);
  return <input data-testid="input" ref={ref} />;
}

describe('useDialog', () => {
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    warn.mockRestore();
    vi.useRealTimers();
  });

  it('should have role="dialog" by default', () => {
    const res = render(<Example aria-label="Test dialog" />);
    expect(res.getByTestId('test')).toHaveAttribute('role', 'dialog');
  });

  it('should accept role="alertdialog"', () => {
    const res = render(
      <Example aria-describedby="content-id" aria-label="Test dialog" role="alertdialog" />,
    );
    expect(res.getByTestId('test')).toHaveAttribute('role', 'alertdialog');
  });

  it('should focus the overlay on mount', () => {
    const res = render(<Example aria-label="Test dialog" />);
    const el = res.getByTestId('test');
    expect(el).toHaveAttribute('tabIndex', '-1');
    expect(document.activeElement).toBe(el);
  });

  it('should not focus the overlay if something inside is auto focused', () => {
    const res = render(
      <Example aria-label="Test dialog">
        <AutoFocusInput />
      </Example>,
    );
    expect(document.activeElement).toBe(res.getByTestId('input'));
  });

  it('waits until the dialog has entered before focusing it', () => {
    const res = render(<Example aria-label="Test dialog" isEntering />);
    const el = res.getByTestId('test');
    expect(document.activeElement).not.toBe(el);
    res.rerender(<Example aria-label="Test dialog" />);
    expect(document.activeElement).toBe(el);
  });

  it('is labelled by its title when rendered', () => {
    const res = render(<Example showTitle />);
    const el = res.getByTestId('test');
    const title = res.getByRole('heading');
    expect(title.id).toBeTruthy();
    expect(el).toHaveAttribute('aria-labelledby', title.id);
    expect(res.getByRole('dialog', { name: 'Title' })).toBe(el);
  });

  it('does not point aria-labelledby to a title that is not rendered', () => {
    const res = render(<Example aria-label="Label" />);
    expect(res.getByTestId('test')).not.toHaveAttribute('aria-labelledby');

    const withoutTitle = render(<Example />);
    expect(withoutTitle.getAllByTestId('test')[1]).not.toHaveAttribute('aria-labelledby');
  });

  it('prefers aria-label and an explicit aria-labelledby over the title', () => {
    const res = render(<Example aria-label="Explicit" showTitle />);
    expect(res.getByTestId('test')).not.toHaveAttribute('aria-labelledby');
    expect(res.getByTestId('test')).toHaveAttribute('aria-label', 'Explicit');
    res.rerender(<Example aria-labelledby="external" showTitle />);
    expect(res.getByTestId('test')).toHaveAttribute('aria-labelledby', 'external');
  });

  it('works without a ref (no focus management)', () => {
    function NoRef() {
      const { dialogProps } = useDialog({ 'aria-label': 'No ref' });
      return <div {...dialogProps} />;
    }
    const res = render(<NoRef />);
    expect(res.getByRole('dialog', { name: 'No ref' })).not.toHaveFocus();
  });

  it('re-focuses the dialog after a delay without leaking the blur to parents', () => {
    vi.useFakeTimers();
    const onBlur = vi.fn();
    const res = render(<Example aria-label="Test dialog" onBlur={onBlur} />);
    const el = res.getByTestId('test');
    expect(el).toHaveFocus();
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(el).toHaveFocus();
    expect(onBlur).not.toHaveBeenCalled();
  });

  describe('aria-describedby for alertdialog', () => {
    function AlertDialogExample(props: AriaDialogProps & { showContent?: boolean }) {
      const ref = useRef<HTMLDivElement>(null);
      const { dialogProps, titleProps, contentProps } = useDialog(
        { role: 'alertdialog', ...props },
        ref,
      );
      return (
        <div ref={ref} {...dialogProps} data-testid="test">
          <h2 {...titleProps}>Alert Title</h2>
          {props.showContent && <p {...contentProps}>Alert message content</p>}
        </div>
      );
    }

    it('should set aria-describedby on alertdialog when content is rendered', () => {
      const res = render(<AlertDialogExample aria-label="Test" showContent />);
      const el = res.getByTestId('test');
      const contentEl = el.querySelector('p')!;
      expect(contentEl.id).toBeTruthy();
      expect(el).toHaveAttribute('aria-describedby', contentEl.id);
    });

    it('does not set aria-describedby when the content is not rendered', () => {
      const res = render(<AlertDialogExample aria-label="Test" />);
      expect(res.getByTestId('test')).not.toHaveAttribute('aria-describedby');
    });

    it('should not auto-wire aria-describedby on regular dialog', () => {
      function RegularDialogExample() {
        const ref = useRef<HTMLDivElement>(null);
        const { dialogProps, titleProps, contentProps } = useDialog({ 'aria-label': 'Test' }, ref);
        return (
          <div ref={ref} {...dialogProps} data-testid="test">
            <h2 {...titleProps}>Title</h2>
            <p {...contentProps}>Content</p>
          </div>
        );
      }
      const res = render(<RegularDialogExample />);
      expect(res.getByTestId('test')).not.toHaveAttribute('aria-describedby');
    });

    it('should allow aria-describedby override on alertdialog', () => {
      const res = render(
        <AlertDialogExample aria-describedby="custom-id" aria-label="Test" showContent />,
      );
      expect(res.getByTestId('test')).toHaveAttribute('aria-describedby', 'custom-id');
    });

    it('should not generate contentProps.id when aria-describedby is provided', () => {
      const res = render(
        <AlertDialogExample aria-describedby="custom-id" aria-label="Test" showContent />,
      );
      expect(res.getByTestId('test').querySelector('p')).not.toHaveAttribute('id');
    });
  });

  describe('dev warnings', () => {
    it('should warn when dialog has no accessible title', () => {
      render(<Example />);
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('A dialog must have a title for accessibility'),
      );
      expect(warn).toHaveBeenCalledTimes(1);
    });

    it('should not warn when aria-label is provided', () => {
      render(<Example aria-label="My dialog" />);
      expect(warn).not.toHaveBeenCalled();
    });

    it('should not warn when aria-labelledby points to an element', () => {
      render(
        <>
          <span id="some-id">Label</span>
          <Example aria-labelledby="some-id" />
        </>,
      );
      expect(warn).not.toHaveBeenCalled();
    });

    it('should not warn when a title element is rendered', () => {
      render(<Example showTitle />);
      expect(warn).not.toHaveBeenCalled();
    });
  });
});
