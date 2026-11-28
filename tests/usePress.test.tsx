/*
 * Test cases adapted from React Aria's usePress tests.
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { act, fireEvent, render, screen } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePress, type PressHookProps } from '../src/interactions/usePress';
import { ClearPressResponder, PressResponder } from '../src/interactions/PressResponder';
import type { PressEvent } from '../src/types';

type Recorded = Record<string, unknown>;

interface ExampleProps extends PressHookProps {
  elementType?: 'div' | 'a' | 'button' | 'input';
  children?: ComponentChildren;
  [key: string]: unknown;
}

function Example({ elementType: ElementType = 'div', children, ...props }: ExampleProps) {
  const {
    isDisabled,
    isPressed: isPressedProp,
    onPress,
    onPressStart,
    onPressEnd,
    onPressUp,
    onPressChange,
    onClick,
    preventFocusOnPress,
    shouldCancelOnPointerExit,
    allowTextSelectionOnPress,
    ...domProps
  } = props;
  const { pressProps, isPressed } = usePress({
    isDisabled,
    isPressed: isPressedProp,
    onPress,
    onPressStart,
    onPressEnd,
    onPressUp,
    onPressChange,
    onClick,
    preventFocusOnPress,
    shouldCancelOnPointerExit,
    allowTextSelectionOnPress,
  });
  const Tag = ElementType as 'div';
  return (
    <Tag
      {...(domProps as Record<string, unknown>)}
      {...pressProps}
      tabIndex={0}
      data-pressed={isPressed || undefined}
    >
      {ElementType !== 'input' ? (children ?? 'test') : undefined}
    </Tag>
  );
}

function recorder() {
  const events: Recorded[] = [];
  const addEvent = (event: PressEvent) =>
    events.push({
      type: event.type,
      target: event.target,
      pointerType: event.pointerType,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      shiftKey: event.shiftKey,
      altKey: event.altKey,
      x: event.x,
      y: event.y,
    });
  return {
    events,
    handlers: {
      onPressStart: addEvent,
      onPressEnd: addEvent,
      onPressUp: addEvent,
      onPress: addEvent,
      onPressChange: (pressed: boolean) => events.push({ type: 'presschange', pressed }),
      onClick: (event: MouseEvent) => events.push({ type: event.type, target: event.target }),
    },
  };
}

function press(type: string, target: Element, pointerType: string, extra: Recorded = {}) {
  return {
    type,
    target,
    pointerType,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    x: 0,
    y: 0,
    ...extra,
  };
}

function types(events: Recorded[]) {
  return events.map((event) =>
    event.type === 'presschange' ? `presschange:${String(event.pressed)}` : String(event.type),
  );
}

const pointer = (pointerType: string, init: Record<string, unknown> = {}) => ({
  pointerId: 1,
  pointerType,
  button: 0,
  clientX: 0,
  clientY: 0,
  ...init,
});

describe('usePress', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    if (vi.isFakeTimers()) {
      act(() => {
        vi.runOnlyPendingTimers();
      });
    }
    vi.useRealTimers();
  });

  describe('pointer events', () => {
    it('fires press events for a mouse pointer and waits for click to fire onPress', () => {
      const { events, handlers } = recorder();
      render(<Example {...handlers} />);
      const el = screen.getByText('test');

      expect(fireEvent.pointerDown(el, pointer('mouse'))).toBe(true);
      expect(fireEvent.mouseDown(el)).toBe(true);
      fireEvent.pointerUp(el, pointer('mouse'));
      // onPress is delayed until the click event.
      expect(types(events)).toEqual(['pressstart', 'presschange:true']);
      fireEvent.mouseUp(el);
      expect(fireEvent.click(el, { detail: 1 })).toBe(true);

      expect(events).toEqual([
        press('pressstart', el, 'mouse'),
        { type: 'presschange', pressed: true },
        press('pressup', el, 'mouse'),
        press('pressend', el, 'mouse'),
        { type: 'presschange', pressed: false },
        press('press', el, 'mouse'),
        { type: 'click', target: el },
      ]);
    });

    it('fires press events for touch pointers', () => {
      const { events, handlers } = recorder();
      render(<Example {...handlers} />);
      const el = screen.getByText('test');

      fireEvent.pointerDown(el, pointer('touch'));
      fireEvent.pointerUp(el, pointer('touch'));
      fireEvent.click(el, { detail: 1 });

      expect(events.filter((event) => event.type !== 'presschange')).toEqual([
        press('pressstart', el, 'touch'),
        press('pressup', el, 'touch'),
        press('pressend', el, 'touch'),
        press('press', el, 'touch'),
        { type: 'click', target: el },
      ]);
    });

    it('fires press and focuses after a long touch even if the browser fires no click', () => {
      const { events, handlers } = recorder();
      render(<Example {...handlers} />);
      const el = screen.getByText('test');

      fireEvent.pointerDown(el, pointer('touch'));
      fireEvent.pointerUp(el, pointer('touch'));
      expect(types(events)).toEqual(['pressstart', 'presschange:true']);

      act(() => {
        vi.advanceTimersByTime(80);
      });
      expect(document.activeElement).toBe(el);
      expect(types(events)).toEqual([
        'pressstart',
        'presschange:true',
        'pressup',
        'pressend',
        'presschange:false',
        'press',
        'click',
      ]);
    });

    it('cancels the press when click propagation is stopped by a child', () => {
      const { events, handlers } = recorder();
      render(
        <Example {...handlers}>
          <div data-testid="inner" onClick={(event) => event.stopPropagation()} />
        </Example>,
      );
      const inner = screen.getByTestId('inner');
      const el = inner.parentElement!;

      fireEvent.pointerDown(inner, pointer('mouse'));
      fireEvent.pointerUp(inner, pointer('mouse'));
      fireEvent.click(inner, { detail: 1 });
      act(() => {
        vi.advanceTimersByTime(90);
      });

      expect(events).toEqual([
        press('pressstart', el, 'mouse'),
        { type: 'presschange', pressed: true },
        press('pressend', el, 'mouse'),
        { type: 'presschange', pressed: false },
      ]);
    });

    it('ends the press when the pointer leaves and restarts it on re-entry', () => {
      const { events, handlers } = recorder();
      render(<Example {...handlers} />);
      const el = screen.getByText('test');
      el.releasePointerCapture = vi.fn();

      fireEvent.pointerDown(el, pointer('mouse'));
      expect(el.releasePointerCapture).toHaveBeenCalledWith(1);
      fireEvent.pointerLeave(el, pointer('mouse'));
      fireEvent.pointerUp(document.body, pointer('mouse'));
      fireEvent.click(document.body, { detail: 1 });
      expect(types(events)).toEqual([
        'pressstart',
        'presschange:true',
        'pressend',
        'presschange:false',
      ]);

      events.length = 0;
      fireEvent.pointerDown(el, pointer('mouse'));
      fireEvent.pointerLeave(el, pointer('mouse'));
      fireEvent.pointerEnter(el, pointer('mouse'));
      fireEvent.pointerUp(el, pointer('mouse'));
      fireEvent.click(el, { detail: 1 });
      expect(types(events)).toEqual([
        'pressstart',
        'presschange:true',
        'pressend',
        'presschange:false',
        'pressstart',
        'presschange:true',
        'pressup',
        'pressend',
        'presschange:false',
        'press',
        'click',
      ]);
    });

    it('releases pointer capture only when the target has it', () => {
      render(<Example />);
      const el = screen.getByText('test');
      el.hasPointerCapture = vi.fn(() => false);
      el.releasePointerCapture = vi.fn();
      fireEvent.pointerDown(el, pointer('mouse'));
      expect(el.hasPointerCapture).toHaveBeenCalledWith(1);
      expect(el.releasePointerCapture).not.toHaveBeenCalled();
    });

    it('cancels presses on pointercancel and dragstart', () => {
      const { events, handlers } = recorder();
      render(<Example {...handlers} draggable />);
      const el = screen.getByText('test');

      fireEvent.pointerDown(el, pointer('touch'));
      fireEvent.pointerCancel(el, pointer('touch'));
      fireEvent.pointerDown(el, pointer('mouse', { pointerId: 2 }));
      fireEvent.dragStart(el);
      fireEvent.click(el, { detail: 1 });

      expect(types(events)).toEqual([
        'pressstart',
        'presschange:true',
        'pressend',
        'presschange:false',
        'pressstart',
        'presschange:true',
        'pressend',
        'presschange:false',
      ]);
    });

    it('cancels when leaving the target with shouldCancelOnPointerExit', () => {
      const { events, handlers } = recorder();
      render(<Example {...handlers} shouldCancelOnPointerExit />);
      const el = screen.getByText('test');

      fireEvent.pointerDown(el, pointer('mouse'));
      fireEvent.pointerLeave(el, pointer('mouse'));
      fireEvent.pointerEnter(el, pointer('mouse'));
      fireEvent.pointerUp(el, pointer('mouse'));
      fireEvent.click(el, { detail: 1 });

      // The press does not restart; releasing over the target still reports onPressUp.
      expect(types(events)).toEqual([
        'pressstart',
        'presschange:true',
        'pressend',
        'presschange:false',
        'pressup',
      ]);
    });

    it('reports modifier keys', () => {
      const onPress = vi.fn();
      render(<Example onPress={onPress} />);
      const el = screen.getByText('test');
      fireEvent.pointerDown(el, pointer('mouse', { shiftKey: true }));
      fireEvent.pointerUp(el, pointer('mouse', { shiftKey: true }));
      fireEvent.click(el, { detail: 1, metaKey: true, shiftKey: true });
      expect(onPress).toHaveBeenCalledWith(
        expect.objectContaining({ metaKey: true, shiftKey: true, ctrlKey: false }),
      );
    });

    it('only handles left clicks', () => {
      const onPressStart = vi.fn();
      render(<Example onPressStart={onPressStart} />);
      const el = screen.getByText('test');
      fireEvent.pointerDown(el, pointer('mouse', { button: 1 }));
      fireEvent.pointerDown(el, pointer('mouse', { button: 2 }));
      expect(onPressStart).not.toHaveBeenCalled();
    });

    it('fires onPressUp for releases that started elsewhere', () => {
      const onPressUp = vi.fn();
      const onPress = vi.fn();
      render(<Example onPressUp={onPressUp} onPress={onPress} />);
      const el = screen.getByText('test');
      fireEvent.pointerUp(el, pointer('mouse'));
      expect(onPressUp).toHaveBeenCalledWith(expect.objectContaining({ type: 'pressup' }));
      expect(onPress).not.toHaveBeenCalled();
    });

    it('ignores virtual pointer events and handles the following click as virtual', () => {
      const { events, handlers } = recorder();
      render(<Example {...handlers} />);
      const el = screen.getByText('test');

      fireEvent.pointerDown(el, pointer('mouse', { width: 0, height: 0 }));
      fireEvent.pointerUp(el, pointer('mouse', { width: 0, height: 0 }));
      expect(events).toEqual([]);
      fireEvent.click(el, { detail: 1 });

      expect(events).toEqual([
        press('pressstart', el, 'virtual'),
        { type: 'presschange', pressed: true },
        press('pressup', el, 'virtual'),
        press('pressend', el, 'virtual'),
        { type: 'presschange', pressed: false },
        press('press', el, 'virtual'),
        { type: 'click', target: el },
      ]);
    });

    it('does not fire press events or onClick for disabled elements', () => {
      const { events, handlers } = recorder();
      render(<Example {...handlers} isDisabled />);
      const el = screen.getByText('test');
      fireEvent.pointerDown(el, pointer('mouse'));
      fireEvent.pointerUp(el, pointer('mouse'));
      const notPrevented = fireEvent.click(el, { detail: 1 });
      fireEvent.keyDown(el, { key: 'Enter' });
      fireEvent.keyUp(el, { key: 'Enter' });
      fireEvent.click(el);

      expect(notPrevented).toBe(false);
      expect(events).toEqual([]);
    });

    it('cancels an active press when the target becomes disabled', () => {
      const { events, handlers } = recorder();
      const { rerender } = render(<Example {...handlers} />);
      const el = screen.getByText('test');
      fireEvent.pointerDown(el, pointer('mouse'));
      rerender(<Example {...handlers} isDisabled />);
      fireEvent.pointerUp(el, pointer('mouse'));
      fireEvent.click(el, { detail: 1 });
      expect(types(events)).toEqual([
        'pressstart',
        'presschange:true',
        'pressend',
        'presschange:false',
      ]);
    });

    it('fires press when the pointer is released over a descendant', () => {
      const onPress = vi.fn();
      render(
        <Example onPress={onPress}>
          <span>child</span>
        </Example>,
      );
      const child = screen.getByText('child');
      fireEvent.pointerDown(child, pointer('touch'));
      fireEvent.pointerUp(child, pointer('touch'));
      fireEvent.click(child, { detail: 1 });
      expect(onPress).toHaveBeenCalledTimes(1);
      expect(onPress.mock.calls[0]![0].target).toBe(child.parentElement);
    });

    it('disables text selection while pressed and restores it afterwards', () => {
      render(<Example style={{ userSelect: 'text' }} />);
      const el = screen.getByText('test');
      fireEvent.pointerDown(el, pointer('touch'));
      expect(el.style.userSelect).toBe('none');
      fireEvent.pointerUp(el, pointer('touch'));
      fireEvent.click(el, { detail: 1 });
      expect(el.style.userSelect).toBe('text');
    });

    it('keeps text selection when allowTextSelectionOnPress is set', () => {
      render(<Example allowTextSelectionOnPress />);
      const el = screen.getByText('test');
      fireEvent.pointerDown(el, pointer('touch'));
      expect(el.style.userSelect).toBe('');
    });

    it('restores text selection when unmounted mid-press', () => {
      const { unmount } = render(<Example />);
      const el = screen.getByText('test');
      fireEvent.pointerDown(el, pointer('touch'));
      expect(el.style.userSelect).toBe('none');
      act(() => {
        unmount();
      });
      expect(el.style.userSelect).toBe('');
    });

    it('supports a controlled isPressed state', () => {
      render(<Example isPressed />);
      expect(screen.getByText('test')).toHaveAttribute('data-pressed');
    });

    it('reports pointer coordinates relative to the target', () => {
      const onPressStart = vi.fn();
      render(<Example onPressStart={onPressStart} />);
      const el = screen.getByText('test');
      el.getBoundingClientRect = () =>
        ({ left: 10, top: 20, width: 100, height: 50, right: 110, bottom: 70 }) as DOMRect;
      fireEvent.pointerDown(el, pointer('mouse', { clientX: 35, clientY: 45 }));
      expect(onPressStart).toHaveBeenCalledWith(expect.objectContaining({ x: 25, y: 25 }));
    });
  });

  describe('focus', () => {
    it('does not move focus when preventFocusOnPress is set', async () => {
      vi.useRealTimers();
      const user = userEvent.setup();
      render(
        <>
          <button>Before</button>
          <Example elementType="button" preventFocusOnPress />
        </>,
      );
      const before = screen.getByRole('button', { name: 'Before' });
      before.focus();
      await user.click(screen.getByRole('button', { name: 'test' }));
      expect(document.activeElement).toBe(before);
    });

    it('moves focus to the target on press by default', async () => {
      vi.useRealTimers();
      const user = userEvent.setup();
      render(<Example elementType="button" />);
      const button = screen.getByRole('button', { name: 'test' });
      await user.click(button);
      expect(document.activeElement).toBe(button);
    });
  });

  describe('keyboard events', () => {
    it('fires press events on Enter and Space for non-link elements', () => {
      const { events, handlers } = recorder();
      render(<Example {...handlers} role="button" />);
      const el = screen.getByText('test');

      const allowEnter = fireEvent.keyDown(el, { key: 'Enter' });
      fireEvent.keyUp(el, { key: 'Enter' });
      const allowSpace = fireEvent.keyDown(el, { key: ' ' });
      fireEvent.keyUp(el, { key: ' ' });

      // Prevent default so the browser does not also click or scroll.
      expect(allowEnter).toBe(false);
      expect(allowSpace).toBe(false);
      expect(events.filter((event) => event.type !== 'presschange')).toEqual([
        press('pressstart', el, 'keyboard'),
        press('pressup', el, 'keyboard'),
        press('pressend', el, 'keyboard'),
        press('press', el, 'keyboard'),
        { type: 'click', target: el },
        press('pressstart', el, 'keyboard'),
        press('pressup', el, 'keyboard'),
        press('pressend', el, 'keyboard'),
        press('press', el, 'keyboard'),
        { type: 'click', target: el },
      ]);
    });

    it('reports the key and keyboard coordinates at the center of the target', () => {
      const onPress = vi.fn();
      render(<Example onPress={onPress} />);
      const el = screen.getByText('test');
      el.getBoundingClientRect = () =>
        ({ left: 0, top: 0, width: 80, height: 40, right: 80, bottom: 40 }) as DOMRect;
      fireEvent.keyDown(el, { key: 'Enter' });
      fireEvent.keyUp(el, { key: 'Enter' });
      expect(onPress).toHaveBeenCalledWith(expect.objectContaining({ key: 'Enter', x: 40, y: 20 }));
    });

    it('only presses links with Enter and lets the browser follow them', () => {
      const { events, handlers } = recorder();
      render(<Example {...handlers} elementType="a" href="#link" />);
      const el = screen.getByText('test');

      expect(fireEvent.keyDown(el, { key: ' ' })).toBe(true);
      fireEvent.keyUp(el, { key: ' ' });
      expect(events).toEqual([]);

      // Enter keeps its default so the browser follows the link.
      expect(fireEvent.keyDown(el, { key: 'Enter' })).toBe(true);
      fireEvent.keyUp(el, { key: 'Enter' });
      expect(types(events)).toEqual([
        'pressstart',
        'presschange:true',
        'pressup',
        'pressend',
        'presschange:false',
        'press',
        'click',
      ]);
    });

    it('only presses role="link" elements with Enter', () => {
      const onPress = vi.fn();
      render(<Example onPress={onPress} role="link" />);
      const el = screen.getByText('test');
      fireEvent.keyDown(el, { key: ' ' });
      fireEvent.keyUp(el, { key: ' ' });
      expect(onPress).not.toHaveBeenCalled();
      fireEvent.keyDown(el, { key: 'Enter' });
      fireEvent.keyUp(el, { key: 'Enter' });
      expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('opens a link with role="button" when Space is pressed', () => {
      const onLinkClick = vi.fn((event: MouseEvent) => event.preventDefault());
      const onPress = vi.fn();
      render(<Example elementType="a" href="#space" role="button" onPress={onPress} />);
      const el = screen.getByText('test');
      el.addEventListener('click', onLinkClick);
      fireEvent.keyDown(el, { key: ' ' });
      fireEvent.keyUp(el, { key: ' ' });
      expect(onPress).toHaveBeenCalledTimes(1);
      expect(onLinkClick).toHaveBeenCalledTimes(1);
      expect(onLinkClick.mock.calls[0]![0].detail).toBe(1);
    });

    it('reports keyboard modifier keys', () => {
      const onPressStart = vi.fn();
      render(<Example onPressStart={onPressStart} />);
      const el = screen.getByText('test');
      fireEvent.keyDown(el, { key: 'Enter', shiftKey: true, altKey: true });
      expect(onPressStart).toHaveBeenCalledWith(
        expect.objectContaining({ shiftKey: true, altKey: true, pointerType: 'keyboard' }),
      );
    });

    it('ends the press without firing onPress when keyup happens elsewhere', () => {
      const { events, handlers } = recorder();
      render(<Example {...handlers} />);
      const el = screen.getByText('test');
      fireEvent.keyDown(el, { key: ' ' });
      fireEvent.keyUp(document.body, { key: ' ' });
      expect(types(events)).toEqual([
        'pressstart',
        'presschange:true',
        'pressend',
        'presschange:false',
      ]);

      events.length = 0;
      fireEvent.keyDown(el, { key: ' ' });
      fireEvent.keyUp(el, { key: ' ' });
      expect(types(events)).toContain('press');
    });

    it('ignores repeating keydown events', () => {
      const onPressStart = vi.fn();
      render(<Example onPressStart={onPressStart} />);
      const el = screen.getByText('test');
      fireEvent.keyDown(el, { key: 'Enter', repeat: true });
      expect(onPressStart).not.toHaveBeenCalled();
      fireEvent.keyDown(el, { key: 'Enter' });
      fireEvent.keyDown(el, { key: 'Enter', repeat: true });
      expect(onPressStart).toHaveBeenCalledTimes(1);
    });

    it('fires on Space for checkboxes without preventing the native toggle', () => {
      const onPress = vi.fn();
      render(<Example elementType="input" type="checkbox" onPress={onPress} />);
      const el = screen.getByRole('checkbox');
      expect(fireEvent.keyDown(el, { key: ' ' })).toBe(true);
      expect(fireEvent.keyUp(el, { key: ' ' })).toBe(true);
      expect(onPress).toHaveBeenCalledTimes(1);

      // Enter does not toggle checkboxes, so it does not press either.
      expect(fireEvent.keyDown(el, { key: 'Enter' })).toBe(true);
      fireEvent.keyUp(el, { key: 'Enter' });
      expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('ignores keys typed into text inputs', () => {
      const onPress = vi.fn();
      render(<Example elementType="input" type="text" aria-label="Text" onPress={onPress} />);
      const el = screen.getByRole('textbox');
      expect(fireEvent.keyDown(el, { key: ' ' })).toBe(true);
      fireEvent.keyUp(el, { key: ' ' });
      expect(onPress).not.toHaveBeenCalled();
    });

    it('does not prevent Control+Enter on macOS so the context menu can open', () => {
      const platform = vi.spyOn(window.navigator, 'platform', 'get').mockReturnValue('MacIntel');
      render(<Example />);
      const el = screen.getByText('test');
      expect(fireEvent.keyDown(el, { key: 'Enter', ctrlKey: true })).toBe(true);
      fireEvent.keyUp(el, { key: 'Enter', ctrlKey: true });
      expect(fireEvent.keyDown(el, { key: 'Enter' })).toBe(false);
      platform.mockRestore();
    });

    it('fires keyup for keys pressed while Meta was held on macOS', () => {
      const platform = vi.spyOn(window.navigator, 'platform', 'get').mockReturnValue('MacIntel');
      const onPress = vi.fn();
      const onPressEnd = vi.fn();
      render(<Example onPress={onPress} onPressEnd={onPressEnd} />);
      const el = screen.getByText('test');
      fireEvent.keyDown(el, { key: 'Meta', metaKey: true });
      fireEvent.keyDown(el, { key: 'Enter', metaKey: true });
      // macOS never fires keyup for Enter while Meta is held; only Meta's keyup arrives.
      fireEvent.keyUp(el, { key: 'Meta' });
      expect(onPressEnd).toHaveBeenCalledTimes(1);
      expect(onPress).toHaveBeenCalledWith(expect.objectContaining({ metaKey: true }));
      platform.mockRestore();
    });
  });

  describe('virtual click events', () => {
    it('fires press events for virtual clicks from screen readers', () => {
      const { events, handlers } = recorder();
      render(<Example {...handlers} />);
      const el = screen.getByText('test');
      fireEvent.click(el);
      expect(events).toEqual([
        press('pressstart', el, 'virtual'),
        { type: 'presschange', pressed: true },
        press('pressup', el, 'virtual'),
        press('pressend', el, 'virtual'),
        { type: 'presschange', pressed: false },
        press('press', el, 'virtual'),
        { type: 'click', target: el },
      ]);
    });

    it('ignores synthetic clicks fired during a press handler', () => {
      const onPress = vi.fn();
      function Clicker() {
        const { pressProps } = usePress({
          onPressUp: (event) => (event.target as HTMLElement).click(),
          onPress,
        });
        return <div {...pressProps}>clicker</div>;
      }
      render(<Clicker />);
      fireEvent.click(screen.getByText('clicker'));
      expect(onPress).toHaveBeenCalledTimes(1);
    });
  });

  describe('event bubbling', () => {
    function Nested({ inner, outer }: { inner: PressHookProps; outer: PressHookProps }) {
      const { pressProps: outerProps } = usePress(outer);
      const { pressProps: innerProps } = usePress(inner);
      return (
        <div {...outerProps}>
          <div {...innerProps} data-testid="inner" role="button" tabIndex={0}>
            inner
          </div>
        </div>
      );
    }

    const interactions: Array<[string, (el: Element) => void]> = [
      [
        'pointer',
        (el) => {
          fireEvent.pointerDown(el, pointer('mouse'));
          fireEvent.pointerUp(el, pointer('mouse'));
          fireEvent.click(el, { detail: 1 });
        },
      ],
      [
        'keyboard',
        (el) => {
          fireEvent.keyDown(el, { key: 'Enter' });
          fireEvent.keyUp(el, { key: 'Enter' });
        },
      ],
      ['virtual', (el) => fireEvent.click(el)],
    ];

    for (const [name, interact] of interactions) {
      it(`stops propagation to parent pressables by default (${name})`, () => {
        const outer = vi.fn();
        const inner = vi.fn();
        render(
          <Nested
            outer={{ onPressStart: outer, onPressEnd: outer, onPress: outer }}
            inner={{ onPressStart: inner, onPressEnd: inner, onPress: inner }}
          />,
        );
        interact(screen.getByTestId('inner'));
        expect(outer).not.toHaveBeenCalled();
        expect(inner).toHaveBeenCalledTimes(3);
      });

      it(`allows propagation with continuePropagation (${name})`, () => {
        const outer = vi.fn();
        const inner = vi.fn((event: PressEvent) => event.continuePropagation());
        render(
          <Nested
            outer={{ onPressStart: outer, onPressEnd: outer, onPress: outer }}
            inner={{ onPressStart: inner, onPressEnd: inner, onPress: inner }}
          />,
        );
        interact(screen.getByTestId('inner'));
        expect(inner).toHaveBeenCalledTimes(3);
        expect(outer).toHaveBeenCalledTimes(3);
      });
    }
  });

  describe('PressResponder', () => {
    it('passes press props to the nearest pressable descendant', () => {
      const onPress = vi.fn();
      const onChildPress = vi.fn();
      render(
        <PressResponder onPress={onPress}>
          <Example onPress={onChildPress} />
        </PressResponder>,
      );
      fireEvent.click(screen.getByText('test'));
      expect(onPress).toHaveBeenCalledTimes(1);
      expect(onChildPress).toHaveBeenCalledTimes(1);
    });

    it('merges nested responders and is cleared by ClearPressResponder', () => {
      const outer = vi.fn();
      const inner = vi.fn();
      const cleared = vi.fn();
      render(
        <PressResponder onPress={outer}>
          <PressResponder onPress={inner}>
            <Example />
          </PressResponder>
          <ClearPressResponder>
            <Example onPress={cleared}>cleared</Example>
          </ClearPressResponder>
        </PressResponder>,
      );
      fireEvent.click(screen.getByText('test'));
      expect(outer).toHaveBeenCalledTimes(1);
      expect(inner).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByText('cleared'));
      expect(cleared).toHaveBeenCalledTimes(1);
      expect(outer).toHaveBeenCalledTimes(1);
    });

    it('warns when no pressable child registers', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      render(
        <PressResponder onPress={() => {}}>
          <div />
        </PressResponder>,
      );
      act(() => {
        vi.runOnlyPendingTimers();
      });
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('PressResponder'));
      warn.mockRestore();
    });
  });

  it('re-renders pressed state for visual feedback', () => {
    function Visual() {
      const [count, setCount] = useState(0);
      const { pressProps, isPressed } = usePress({ onPress: () => setCount((value) => value + 1) });
      return (
        <div {...pressProps} data-pressed={isPressed || undefined}>
          {count}
        </div>
      );
    }
    render(<Visual />);
    const el = screen.getByText('0');
    fireEvent.pointerDown(el, pointer('mouse'));
    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(el).toHaveAttribute('data-pressed');
    fireEvent.pointerUp(el, pointer('mouse'));
    fireEvent.click(el, { detail: 1 });
    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(el).not.toHaveAttribute('data-pressed');
    expect(el).toHaveTextContent('1');
  });
});
