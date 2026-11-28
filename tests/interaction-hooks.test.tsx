/*
 * Test cases adapted from React Aria's interaction tests.
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { act, fireEvent, render, screen } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'preact/hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useContextMenu } from '../src/interactions/useContextMenu';
import { useFocus, useFocusRing } from '../src/interactions/useFocus';
import { Focusable, FocusableProvider, useFocusable } from '../src/interactions/useFocusable';
import {
  getInteractionModality,
  isFocusVisible,
  setInteractionModality,
  useFocusVisible,
  useInteractionModality,
} from '../src/interactions/useFocusVisible';
import { useFocusWithin } from '../src/interactions/useFocusWithin';
import { useHover, type HoverProps } from '../src/interactions/useHover';
import { useInteractOutside } from '../src/interactions/useInteractOutside';
import { useKeyboard } from '../src/interactions/useKeyboard';
import { useLongPress, type LongPressProps } from '../src/interactions/useLongPress';
import { useMove, type MoveProps } from '../src/interactions/useMove';
import { Pressable } from '../src/interactions/Pressable';

const mouse = (init: Record<string, unknown> = {}) => ({
  pointerId: 1,
  pointerType: 'mouse',
  button: 0,
  ...init,
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useHover', () => {
  function HoverTarget(props: HoverProps & { label?: string }) {
    const { hoverProps, isHovered } = useHover(props);
    return (
      <div {...hoverProps} data-hovered={isHovered || undefined}>
        {props.label ?? 'hover'}
      </div>
    );
  }

  it('fires hover start and end for mouse pointers', () => {
    const events: string[] = [];
    render(
      <HoverTarget
        onHoverStart={(event) => events.push(`${event.type}:${event.pointerType}`)}
        onHoverEnd={(event) => events.push(`${event.type}:${event.pointerType}`)}
        onHoverChange={(value) => events.push(`change:${value}`)}
      />,
    );
    const el = screen.getByText('hover');
    fireEvent.pointerEnter(el, mouse());
    expect(el).toHaveAttribute('data-hovered');
    fireEvent.pointerLeave(el, mouse());
    expect(el).not.toHaveAttribute('data-hovered');
    expect(events).toEqual(['hoverstart:mouse', 'change:true', 'hoverend:mouse', 'change:false']);
  });

  it('does not hover for touch, or for emulated mouse events right after a touch', () => {
    vi.useFakeTimers();
    const onHoverStart = vi.fn();
    render(<HoverTarget onHoverStart={onHoverStart} />);
    const el = screen.getByText('hover');
    fireEvent.pointerEnter(el, mouse({ pointerType: 'touch' }));
    fireEvent.pointerUp(el, mouse({ pointerType: 'touch' }));
    // iOS fires an emulated mouse pointerenter after the touch ends.
    fireEvent.pointerEnter(el, mouse());
    expect(onHoverStart).not.toHaveBeenCalled();

    fireEvent.pointerLeave(el, mouse());
    act(() => {
      vi.advanceTimersByTime(600);
    });
    fireEvent.pointerEnter(el, mouse());
    expect(onHoverStart).toHaveBeenCalledTimes(1);
  });

  it('supports pen pointers', () => {
    const onHoverStart = vi.fn();
    render(<HoverTarget onHoverStart={onHoverStart} />);
    fireEvent.pointerEnter(screen.getByText('hover'), mouse({ pointerType: 'pen' }));
    expect(onHoverStart).toHaveBeenCalledWith(expect.objectContaining({ pointerType: 'pen' }));
  });

  it('ignores hover while disabled and ends hover when becoming disabled', () => {
    const onHoverEnd = vi.fn();
    const onHoverStart = vi.fn();
    const { rerender } = render(
      <HoverTarget isDisabled onHoverStart={onHoverStart} onHoverEnd={onHoverEnd} />,
    );
    const el = screen.getByText('hover');
    fireEvent.pointerEnter(el, mouse());
    expect(onHoverStart).not.toHaveBeenCalled();

    rerender(<HoverTarget onHoverStart={onHoverStart} onHoverEnd={onHoverEnd} />);
    fireEvent.pointerEnter(el, mouse());
    expect(el).toHaveAttribute('data-hovered');
    rerender(<HoverTarget isDisabled onHoverStart={onHoverStart} onHoverEnd={onHoverEnd} />);
    expect(onHoverEnd).toHaveBeenCalledTimes(1);
    expect(el).not.toHaveAttribute('data-hovered');
  });

  it('ends hover when the pointer moves over another element without a pointerleave', () => {
    const onHoverEnd = vi.fn();
    render(
      <>
        <HoverTarget onHoverEnd={onHoverEnd} />
        <div>elsewhere</div>
      </>,
    );
    fireEvent.pointerEnter(screen.getByText('hover'), mouse());
    fireEvent.pointerOver(screen.getByText('elsewhere'), mouse());
    expect(onHoverEnd).toHaveBeenCalledTimes(1);
  });

  it('ignores pointer events that bubble from portaled or outside children', () => {
    const onHoverStart = vi.fn();
    render(<HoverTarget onHoverStart={onHoverStart} />);
    const el = screen.getByText('hover');
    const outside = document.createElement('div');
    document.body.append(outside);
    const event = new PointerEvent('pointerenter', { pointerType: 'mouse' });
    Object.defineProperty(event, 'target', { value: outside });
    Object.defineProperty(event, 'composedPath', { value: () => [outside] });
    el.dispatchEvent(event);
    expect(onHoverStart).not.toHaveBeenCalled();
    outside.remove();
  });
});

describe('modality and useFocusVisible', () => {
  function Visible({ isTextInput }: { isTextInput?: boolean }) {
    const { isFocusVisible: visible } = useFocusVisible({ isTextInput });
    const modality = useInteractionModality();
    return (
      <div>
        <output data-testid="visible">{String(visible)}</output>
        <output data-testid="modality">{String(modality)}</output>
        <button>Target</button>
        <input aria-label="Text" />
      </div>
    );
  }

  it('tracks keyboard, pointer, and virtual modality', async () => {
    const user = userEvent.setup();
    render(<Visible />);
    await user.keyboard('{Tab}');
    expect(getInteractionModality()).toBe('keyboard');
    expect(screen.getByTestId('visible')).toHaveTextContent('true');
    expect(screen.getByTestId('modality')).toHaveTextContent('keyboard');

    await user.click(screen.getByRole('button'));
    expect(getInteractionModality()).toBe('pointer');
    expect(isFocusVisible()).toBe(false);
    expect(screen.getByTestId('visible')).toHaveTextContent('false');
    expect(screen.getByTestId('modality')).toHaveTextContent('pointer');

    // A click with detail 0 comes from assistive technology or element.click().
    fireEvent.click(screen.getByRole('button'));
    expect(getInteractionModality()).toBe('virtual');
    expect(isFocusVisible()).toBe(true);
  });

  it('ignores modifier-only and shortcut key presses', async () => {
    const user = userEvent.setup();
    render(<Visible />);
    await user.click(screen.getByRole('button'));
    await user.keyboard('{Shift}');
    await user.keyboard('{Control>}c{/Control}');
    expect(getInteractionModality()).toBe('pointer');
  });

  it('lets callers set the interaction modality', () => {
    render(<Visible />);
    act(() => setInteractionModality('pointer'));
    expect(screen.getByTestId('visible')).toHaveTextContent('false');
    act(() => setInteractionModality('keyboard'));
    expect(getInteractionModality()).toBe('keyboard');
    expect(screen.getByTestId('visible')).toHaveTextContent('true');
    expect(screen.getByTestId('modality')).toHaveTextContent('keyboard');
    act(() => setInteractionModality('virtual'));
    expect(screen.getByTestId('modality')).toHaveTextContent('virtual');
  });

  it('does not show focus rings while typing into a text input', async () => {
    const user = userEvent.setup();
    render(<Visible isTextInput />);
    await user.click(screen.getByRole('textbox'));
    await user.keyboard('abc');
    expect(screen.getByTestId('visible')).toHaveTextContent('false');
    await user.keyboard('{Escape}');
    expect(screen.getByTestId('visible')).toHaveTextContent('true');
  });

  it('switches to keyboard modality when native validation moves focus', async () => {
    render(
      <form>
        <input aria-label="Required" required />
        <button>Submit</button>
      </form>,
    );
    act(() => setInteractionModality('pointer'));
    const input = screen.getByRole('textbox');
    input.dispatchEvent(new Event('invalid', { cancelable: true }));
    input.focus();
    await act(async () => {
      await Promise.resolve();
    });
    expect(getInteractionModality()).toBe('keyboard');
  });
});

describe('useFocusRing', () => {
  function Ring({ within, isTextInput }: { within?: boolean; isTextInput?: boolean }) {
    const { focusProps, isFocused, isFocusVisible } = useFocusRing({ within, isTextInput });
    return (
      <div
        {...focusProps}
        data-testid="ring"
        data-focused={isFocused || undefined}
        data-focus-visible={isFocusVisible || undefined}
        tabIndex={-1}
      >
        <button>Inner</button>
      </div>
    );
  }

  it('updates focus visibility while focused when the modality changes', async () => {
    const user = userEvent.setup();
    render(<Ring within />);
    const ring = screen.getByTestId('ring');
    await user.click(screen.getByRole('button'));
    expect(ring).toHaveAttribute('data-focused');
    expect(ring).not.toHaveAttribute('data-focus-visible');
    await user.keyboard('{ArrowDown}');
    expect(ring).toHaveAttribute('data-focus-visible');
  });

  it('ignores focus on descendants unless within is set', async () => {
    const user = userEvent.setup();
    render(<Ring />);
    await user.click(screen.getByRole('button'));
    expect(screen.getByTestId('ring')).not.toHaveAttribute('data-focused');
  });
});

describe('useFocus', () => {
  function FocusTarget(props: Parameters<typeof useFocus>[0]) {
    const { focusProps, isFocused } = useFocus(props);
    return (
      <div {...focusProps} tabIndex={-1} data-testid="target" data-focused={isFocused || undefined}>
        <button>Child</button>
      </div>
    );
  }

  it('only handles focus events on the target itself', async () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    const onFocusChange = vi.fn();
    render(<FocusTarget onFocus={onFocus} onBlur={onBlur} onFocusChange={onFocusChange} />);
    act(() => screen.getByRole('button').focus());
    expect(onFocus).not.toHaveBeenCalled();

    act(() => screen.getByTestId('target').focus());
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onFocusChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByTestId('target')).toHaveAttribute('data-focused');
    act(() => screen.getByRole('button').focus());
    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(onFocusChange).toHaveBeenLastCalledWith(false);
  });

  it('does not attach handlers while disabled', () => {
    const onFocus = vi.fn();
    render(<FocusTarget isDisabled onFocus={onFocus} />);
    act(() => screen.getByTestId('target').focus());
    expect(onFocus).not.toHaveBeenCalled();
  });

  it('fires onBlur when a focused button becomes disabled', async () => {
    const onBlur = vi.fn();
    function DisablingButton() {
      const [disabled, setDisabled] = useState(false);
      const { focusProps } = useFocus({ onBlur });
      return (
        <button {...focusProps} disabled={disabled} onClick={() => setDisabled(true)}>
          Disable me
        </button>
      );
    }
    render(<DisablingButton />);
    const button = screen.getByRole('button');
    act(() => button.focus());
    act(() => button.click());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(onBlur).toHaveBeenCalledTimes(1);
  });
});

describe('useFocusWithin', () => {
  function Within({ onBlurWithin, show = true }: { onBlurWithin: () => void; show?: boolean }) {
    const { focusWithinProps, isFocusWithin } = useFocusWithin({ onBlurWithin });
    return (
      <div {...focusWithinProps} data-testid="within" data-within={isFocusWithin || undefined}>
        {show && <button>Removable</button>}
      </div>
    );
  }

  it('ends focus within when the focused child is removed and focus moves elsewhere', () => {
    const onBlurWithin = vi.fn();
    const { rerender } = render(
      <>
        <Within onBlurWithin={onBlurWithin} />
        <button>Outside</button>
      </>,
    );
    act(() => screen.getByRole('button', { name: 'Removable' }).focus());
    expect(screen.getByTestId('within')).toHaveAttribute('data-within');
    rerender(
      <>
        <Within onBlurWithin={onBlurWithin} show={false} />
        <button>Outside</button>
      </>,
    );
    act(() => screen.getByRole('button', { name: 'Outside' }).focus());
    expect(onBlurWithin).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('within')).not.toHaveAttribute('data-within');
  });
});

describe('useKeyboard', () => {
  it('stops propagation by default and continues when asked', () => {
    const parent = vi.fn();
    function Child({ shouldContinue }: { shouldContinue: boolean }) {
      const { keyboardProps } = useKeyboard({
        onKeyDown(event) {
          if (shouldContinue) event.continuePropagation();
        },
        onKeyUp() {},
      });
      return (
        <div onKeyDown={parent} onKeyUp={parent}>
          <input {...keyboardProps} aria-label="Field" />
        </div>
      );
    }
    const { rerender } = render(<Child shouldContinue={false} />);
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'a' });
    fireEvent.keyUp(screen.getByRole('textbox'), { key: 'a' });
    expect(parent).not.toHaveBeenCalled();

    rerender(<Child shouldContinue />);
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'a' });
    expect(parent).toHaveBeenCalledTimes(1);
  });

  it('returns no handlers when none are provided or it is disabled', () => {
    let props: Record<string, unknown> = {};
    function Probe({ isDisabled }: { isDisabled?: boolean }) {
      props = useKeyboard({ isDisabled, onKeyDown: () => {} }).keyboardProps;
      return null;
    }
    render(<Probe isDisabled />);
    expect(props.onKeyDown).toBeUndefined();
  });
});

describe('useFocusable', () => {
  function Target(props: Parameters<typeof useFocusable>[0]) {
    const ref = useRef<HTMLDivElement>(null);
    const { focusableProps } = useFocusable(props, ref);
    return (
      <div {...focusableProps} ref={ref} role="button">
        Focusable
      </div>
    );
  }

  it('sets the tab index from disabled and excludeFromTabOrder', () => {
    const { rerender } = render(<Target />);
    const el = screen.getByRole('button');
    expect(el).toHaveAttribute('tabindex', '0');
    rerender(<Target excludeFromTabOrder />);
    expect(el).toHaveAttribute('tabindex', '-1');
    rerender(<Target isDisabled />);
    expect(el).not.toHaveAttribute('tabindex');
  });

  it('autofocuses once on mount', () => {
    render(<Target autoFocus />);
    expect(document.activeElement).toBe(screen.getByRole('button'));
  });

  it('merges DOM props from a FocusableProvider and syncs its ref', () => {
    const onFocus = vi.fn();
    const providerRef = { current: null as Element | null };
    render(
      <FocusableProvider onFocus={onFocus} aria-describedby="hint" elementRef={providerRef}>
        <Target />
      </FocusableProvider>,
    );
    const el = screen.getByRole('button');
    expect(el).toHaveAttribute('aria-describedby', 'hint');
    act(() => el.focus());
    expect(onFocus).toHaveBeenCalled();
    expect(providerRef.current).toBe(el);
  });

  it('Focusable keeps child props and refs', () => {
    const ref = vi.fn();
    render(
      <Focusable elementRef={ref}>
        <span role="button" tabIndex={-1}>
          Child
        </span>
      </Focusable>,
    );
    const el = screen.getByRole('button');
    expect(el).toHaveAttribute('tabindex', '-1');
    expect(ref).toHaveBeenCalledWith(el);
  });

  it('Pressable composes press, focus, and child handlers', async () => {
    const onPress = vi.fn();
    const onKeyDown = vi.fn();
    const user = userEvent.setup();
    render(
      <Pressable onPress={onPress} onKeyDown={onKeyDown}>
        <div role="button">Pressable</div>
      </Pressable>,
    );
    const el = screen.getByRole('button');
    expect(el).toHaveAttribute('tabindex', '0');
    await user.click(el);
    el.focus();
    await user.keyboard('{Enter}');
    expect(onPress).toHaveBeenCalledTimes(2);
    expect(onKeyDown).toHaveBeenCalled();
  });
});

describe('useLongPress', () => {
  function LongPressTarget(props: LongPressProps & { onClick?: () => void }) {
    const { longPressProps } = useLongPress(props);
    return (
      <button {...longPressProps} onClick={props.onClick}>
        Hold
      </button>
    );
  }

  it('fires start, long press, and end with pointer details', () => {
    vi.useFakeTimers();
    const events: string[] = [];
    const record = (event: { type: string; pointerType: string }) =>
      events.push(`${event.type}:${event.pointerType}`);
    render(
      <LongPressTarget
        onLongPressStart={record}
        onLongPress={record}
        onLongPressEnd={record}
        threshold={300}
      />,
    );
    const el = screen.getByRole('button');
    fireEvent.pointerDown(el, mouse({ pointerType: 'touch' }));
    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(events).toEqual(['longpressstart:touch']);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    // The long press cancels the underlying press, which ends the interaction.
    expect(events).toEqual(['longpressstart:touch', 'longpressend:touch', 'longpress:touch']);
    expect(document.activeElement).toBe(el);
  });

  it('does not fire a long press for short presses and ends the interaction', () => {
    vi.useFakeTimers();
    const onLongPress = vi.fn();
    const onLongPressEnd = vi.fn();
    render(<LongPressTarget onLongPress={onLongPress} onLongPressEnd={onLongPressEnd} />);
    const el = screen.getByRole('button');
    fireEvent.pointerDown(el, mouse());
    fireEvent.pointerUp(el, mouse());
    fireEvent.click(el, { detail: 1 });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(onLongPress).not.toHaveBeenCalled();
    expect(onLongPressEnd).toHaveBeenCalledTimes(1);
  });

  it('prevents the click that follows a long press', () => {
    vi.useFakeTimers();
    const onClick = vi.fn();
    render(<LongPressTarget onLongPress={() => {}} onClick={onClick} />);
    const el = screen.getByRole('button');
    fireEvent.pointerDown(el, mouse());
    act(() => {
      vi.advanceTimersByTime(500);
    });
    fireEvent.pointerUp(el, mouse());
    const allowed = fireEvent.click(el, { detail: 1 });
    expect(allowed).toBe(false);
  });

  it('prevents the context menu after a touch long press', () => {
    vi.useFakeTimers();
    render(<LongPressTarget onLongPress={() => {}} />);
    const el = screen.getByRole('button');
    fireEvent.pointerDown(el, mouse({ pointerType: 'touch' }));
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(fireEvent.contextMenu(el)).toBe(false);
  });

  it('ignores keyboard and other pointer types', () => {
    vi.useFakeTimers();
    const onLongPressStart = vi.fn();
    render(<LongPressTarget pointerType="touch" onLongPressStart={onLongPressStart} />);
    const el = screen.getByRole('button');
    fireEvent.keyDown(el, { key: 'Enter' });
    fireEvent.keyUp(el, { key: 'Enter' });
    fireEvent.pointerDown(el, mouse());
    expect(onLongPressStart).not.toHaveBeenCalled();
  });

  it('describes the long press action for assistive technology', () => {
    const { unmount } = render(
      <LongPressTarget onLongPress={() => {}} accessibilityDescription="Long press to open" />,
    );
    const el = screen.getByRole('button');
    const id = el.getAttribute('aria-describedby');
    expect(id).toBeTruthy();
    expect(document.getElementById(id!)).toHaveTextContent('Long press to open');
    act(() => {
      unmount();
    });
    expect(document.getElementById(id!)).toBeNull();
  });

  it('lets other press handlers on ancestors run', () => {
    vi.useFakeTimers();
    const parent = vi.fn();
    render(
      <div onPointerDown={parent}>
        <LongPressTarget onLongPress={() => {}} />
      </div>,
    );
    fireEvent.pointerDown(screen.getByRole('button'), mouse());
    expect(parent).toHaveBeenCalled();
  });
});

describe('useMove', () => {
  function MoveTarget(props: MoveProps) {
    const { moveProps } = useMove(props);
    return <div {...moveProps} role="slider" tabIndex={0} aria-label="Position" />;
  }

  it('only fires movestart and moveend when the pointer actually moves', () => {
    const events: string[] = [];
    const record = (event: { type: string; deltaX: number; deltaY: number }) =>
      events.push(`${event.type}:${event.deltaX},${event.deltaY}`);
    render(<MoveTarget onMoveStart={record} onMove={record} onMoveEnd={record} />);
    const el = screen.getByRole('slider');

    fireEvent.pointerDown(el, mouse({ clientX: 0, clientY: 0 }));
    fireEvent.pointerUp(el, mouse());
    expect(events).toEqual([]);

    fireEvent.pointerDown(el, mouse({ clientX: 0, clientY: 0 }));
    // Moves are tracked on the window, even outside the element.
    fireEvent.pointerMove(document.body, mouse({ clientX: 5, clientY: 2 }));
    fireEvent.pointerMove(document.body, mouse({ clientX: 5, clientY: 2 }));
    fireEvent.pointerMove(document.body, mouse({ clientX: 7, clientY: 0 }));
    fireEvent.pointerUp(document.body, mouse());
    expect(events).toEqual(['movestart:0,0', 'move:5,2', 'move:2,-2', 'moveend:0,0']);
  });

  it('ignores other pointers and non-primary buttons', () => {
    const onMove = vi.fn();
    render(<MoveTarget onMove={onMove} />);
    const el = screen.getByRole('slider');
    fireEvent.pointerDown(el, mouse({ button: 2 }));
    fireEvent.pointerMove(el, mouse({ clientX: 10 }));
    fireEvent.pointerDown(el, mouse({ clientX: 0 }));
    fireEvent.pointerMove(el, mouse({ pointerId: 2, clientX: 10 }));
    expect(onMove).not.toHaveBeenCalled();
  });

  it('moves with arrow keys and reports modifiers', () => {
    const onMove = vi.fn();
    const onMoveEnd = vi.fn();
    render(<MoveTarget onMove={onMove} onMoveEnd={onMoveEnd} />);
    const el = screen.getByRole('slider');
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
      fireEvent.keyDown(el, { key, altKey: true });
    }
    expect(onMove.mock.calls.map(([event]) => [event.deltaX, event.deltaY])).toEqual([
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]);
    expect(onMove).toHaveBeenCalledWith(expect.objectContaining({ altKey: true }));
    expect(onMoveEnd).toHaveBeenCalledTimes(4);
    fireEvent.keyDown(el, { key: 'a' });
    expect(onMove).toHaveBeenCalledTimes(4);
  });

  it('does nothing while disabled', () => {
    const onMove = vi.fn();
    render(<MoveTarget isDisabled onMove={onMove} />);
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowLeft' });
    expect(onMove).not.toHaveBeenCalled();
  });
});

describe('useInteractOutside', () => {
  function Outside(props: {
    onInteractOutside?: () => void;
    onStart?: () => void;
    isDisabled?: boolean;
  }) {
    const ref = useRef<HTMLDivElement>(null);
    useInteractOutside({
      ref,
      isDisabled: props.isDisabled,
      onInteractOutside: props.onInteractOutside,
      onInteractOutsideStart: props.onStart,
    });
    return (
      <div ref={ref}>
        <button>Inside</button>
      </div>
    );
  }

  function clickOn(el: Element, init: Record<string, unknown> = {}) {
    fireEvent.pointerDown(el, mouse(init));
    fireEvent.pointerUp(el, mouse(init));
    fireEvent.click(el, init);
  }

  it('fires when an interaction starts and ends outside', () => {
    const onInteractOutside = vi.fn();
    const onStart = vi.fn();
    render(
      <>
        <Outside onInteractOutside={onInteractOutside} onStart={onStart} />
        <button>Outside</button>
      </>,
    );
    clickOn(screen.getByRole('button', { name: 'Inside' }));
    expect(onInteractOutside).not.toHaveBeenCalled();
    clickOn(screen.getByRole('button', { name: 'Outside' }));
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onInteractOutside).toHaveBeenCalledTimes(1);
  });

  it('ignores interactions that start inside, right clicks, top-layer elements, and disabled', () => {
    const onInteractOutside = vi.fn();
    const { rerender } = render(
      <>
        <Outside onInteractOutside={onInteractOutside} />
        <button>Outside</button>
        <div data-preact-a11y-top-layer>
          <button>Toast</button>
        </div>
      </>,
    );
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Inside' }), mouse());
    fireEvent.click(screen.getByRole('button', { name: 'Outside' }));
    clickOn(screen.getByRole('button', { name: 'Outside' }), { button: 2 });
    clickOn(screen.getByRole('button', { name: 'Toast' }));
    expect(onInteractOutside).not.toHaveBeenCalled();

    rerender(
      <>
        <Outside onInteractOutside={onInteractOutside} isDisabled />
        <button>Outside</button>
      </>,
    );
    clickOn(screen.getByRole('button', { name: 'Outside' }));
    expect(onInteractOutside).not.toHaveBeenCalled();
  });
});

describe('useContextMenu', () => {
  function ContextTarget(props: {
    onContextMenu?: (event: unknown) => void;
    isDisabled?: boolean;
  }) {
    const { contextMenuProps } = useContextMenu(props);
    return <button {...contextMenuProps}>Context</button>;
  }

  it('reports coordinates relative to the target and prevents the native menu', () => {
    const onContextMenu = vi.fn();
    render(<ContextTarget onContextMenu={onContextMenu} />);
    const el = screen.getByRole('button');
    el.getBoundingClientRect = () => ({ x: 10, y: 10, width: 40, height: 20 }) as DOMRect;
    expect(fireEvent.contextMenu(el, { clientX: 15, clientY: 18 })).toBe(false);
    expect(onContextMenu).toHaveBeenCalledWith(
      expect.objectContaining({ pointerType: 'mouse', x: 5, y: 8, target: el }),
    );
  });

  it('opens once for keyboard shortcuts even if the browser also fires contextmenu', () => {
    const onContextMenu = vi.fn();
    render(<ContextTarget onContextMenu={onContextMenu} />);
    const el = screen.getByRole('button');
    fireEvent.keyDown(el, { key: 'ContextMenu' });
    fireEvent.contextMenu(el);
    expect(onContextMenu).toHaveBeenCalledTimes(1);
    expect(onContextMenu).toHaveBeenCalledWith(
      expect.objectContaining({ pointerType: 'keyboard' }),
    );
  });

  it('supports Control+Enter on macOS', () => {
    vi.useFakeTimers();
    const platform = vi.spyOn(window.navigator, 'platform', 'get').mockReturnValue('MacIntel');
    const onContextMenu = vi.fn();
    render(<ContextTarget onContextMenu={onContextMenu} />);
    fireEvent.keyDown(screen.getByRole('button'), { key: 'Enter', ctrlKey: true });
    act(() => {
      vi.advanceTimersByTime(10);
    });
    expect(onContextMenu).toHaveBeenCalledWith(
      expect.objectContaining({ pointerType: 'keyboard' }),
    );
    platform.mockRestore();
  });

  it('leaves the native menu alone without a handler or while disabled', () => {
    const onContextMenu = vi.fn();
    const { rerender } = render(<ContextTarget />);
    expect(fireEvent.contextMenu(screen.getByRole('button'))).toBe(true);
    rerender(<ContextTarget isDisabled onContextMenu={onContextMenu} />);
    expect(fireEvent.contextMenu(screen.getByRole('button'))).toBe(true);
    expect(onContextMenu).not.toHaveBeenCalled();
  });
});
