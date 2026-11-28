/*
 * Portions ported from React Aria's useTooltip tests and React Aria Components' Tooltip tests.
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { act, fireEvent, render, screen } from '@testing-library/preact';
import { useRef } from 'preact/hooks';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetInteractionModality } from '../src/overlays/focusUtils';
import { useTooltip } from '../src/tooltip/useTooltip';
import { useTooltipTrigger, type AriaTooltipTriggerProps } from '../src/tooltip/useTooltipTrigger';
import {
  TOOLTIP_COOLDOWN,
  TOOLTIP_DELAY,
  UNSAFE_resetTooltipWarmup,
  useTooltipTriggerState,
  type TooltipTriggerStateProps,
} from '../src/tooltip/useTooltipTriggerState';

function Test(props: TooltipTriggerStateProps & AriaTooltipTriggerProps & { label?: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const state = useTooltipTriggerState(props);
  const { triggerProps, tooltipProps } = useTooltipTrigger(props, state, ref);
  const { tooltipProps: finalTooltipProps } = useTooltip(tooltipProps, state);
  const label = props.label ?? 'Trigger';
  return (
    <div>
      <button ref={ref} type="button" {...triggerProps}>
        {label}
      </button>
      {state.isOpen && <span {...finalTooltipProps}>{`${label} tooltip`}</span>}
    </div>
  );
}

const mouse = { pointerType: 'mouse' };

function usePointerModality() {
  fireEvent.pointerMove(document.body, mouse);
}

function hover(element: Element) {
  fireEvent.pointerEnter(element, mouse);
}

function unhover(element: Element) {
  fireEvent.pointerLeave(element, mouse);
}

describe('useTooltipTrigger', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    act(() => {
      vi.runAllTimers();
    });
    vi.useRealTimers();
    UNSAFE_resetTooltipWarmup();
    resetInteractionModality();
  });

  it('does not open after its trigger unmounts during the warmup delay', () => {
    const onOpenChange = vi.fn();
    const view = render(<Test onOpenChange={onOpenChange} />);
    usePointerModality();
    hover(screen.getByRole('button'));
    act(() => {
      view.unmount();
    });
    act(() => {
      vi.advanceTimersByTime(TOOLTIP_DELAY);
    });
    expect(onOpenChange).not.toHaveBeenCalled();

    // The next tooltip still needs the full warmup delay.
    render(<Test label="Other" />);
    hover(screen.getByRole('button', { name: 'Other' }));
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('opens tooltip on hover after delay', () => {
    render(<Test />);
    usePointerModality();
    hover(screen.getByRole('button'));
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(TOOLTIP_DELAY - 1);
    });
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    expect(screen.getByRole('button')).toHaveAttribute(
      'aria-describedby',
      screen.getByRole('tooltip').id,
    );
  });

  it('opens tooltip immediately on hover with `delay: 0`', () => {
    render(<Test delay={0} />);
    usePointerModality();
    hover(screen.getByRole('button'));
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });

  it('hides tooltip when hover leaves the trigger', () => {
    render(<Test delay={0} />);
    usePointerModality();
    hover(screen.getByRole('button'));
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    unhover(screen.getByRole('button'));
    // The close is delayed so the pointer can move onto the tooltip.
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    act(() => {
      vi.runAllTimers();
    });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('keeps tooltip open when it gets hovered', () => {
    render(<Test delay={0} />);
    usePointerModality();
    hover(screen.getByRole('button'));
    const tooltip = screen.getByRole('tooltip');
    unhover(screen.getByRole('button'));
    hover(tooltip);
    act(() => {
      vi.runAllTimers();
    });
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });

  it('hides tooltip when hover leaves the tooltip', () => {
    render(<Test delay={0} />);
    usePointerModality();
    hover(screen.getByRole('button'));
    const tooltip = screen.getByRole('tooltip');
    unhover(screen.getByRole('button'));
    hover(tooltip);
    unhover(tooltip);
    act(() => {
      vi.runAllTimers();
    });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('keeps tooltip open when hover returns to trigger from the tooltip', () => {
    render(<Test delay={0} />);
    usePointerModality();
    hover(screen.getByRole('button'));
    const tooltip = screen.getByRole('tooltip');
    unhover(screen.getByRole('button'));
    hover(tooltip);
    unhover(tooltip);
    hover(screen.getByRole('button'));
    act(() => {
      vi.runAllTimers();
    });
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });

  it('ignores touch hover', () => {
    render(<Test delay={0} />);
    fireEvent.pointerEnter(screen.getByRole('button'), { pointerType: 'touch' });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('shares a global warmup: a second tooltip opens immediately while warm', () => {
    render(
      <>
        <Test label="One" />
        <Test label="Two" />
      </>,
    );
    usePointerModality();
    const one = screen.getByRole('button', { name: 'One' });
    const two = screen.getByRole('button', { name: 'Two' });
    hover(one);
    act(() => {
      vi.advanceTimersByTime(TOOLTIP_DELAY);
    });
    expect(screen.getByRole('tooltip')).toHaveTextContent('One tooltip');

    unhover(one);
    hover(two);
    // Warm: opens immediately, and only one tooltip is visible at a time.
    expect(screen.getAllByRole('tooltip')).toHaveLength(1);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Two tooltip');
  });

  it('cools down after no tooltip has been open for the close delay', () => {
    render(
      <>
        <Test label="One" />
        <Test label="Two" />
      </>,
    );
    usePointerModality();
    const one = screen.getByRole('button', { name: 'One' });
    const two = screen.getByRole('button', { name: 'Two' });
    hover(one);
    act(() => {
      vi.advanceTimersByTime(TOOLTIP_DELAY);
    });
    unhover(one);
    act(() => {
      vi.advanceTimersByTime(TOOLTIP_COOLDOWN + 1);
    });
    expect(screen.queryByRole('tooltip')).toBeNull();

    hover(two);
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(TOOLTIP_DELAY);
    });
    expect(screen.getByRole('tooltip')).toHaveTextContent('Two tooltip');
  });

  it('opens immediately on keyboard focus and closes on blur', () => {
    render(<Test />);
    fireEvent.keyDown(document.body, { key: 'Tab' });
    act(() => screen.getByRole('button').focus());
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    act(() => screen.getByRole('button').blur());
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('does not open on focus that is not focus-visible (pointer focus)', () => {
    render(<Test />);
    fireEvent.pointerDown(screen.getByRole('button'), mouse);
    act(() => screen.getByRole('button').focus());
    act(() => {
      vi.runAllTimers();
    });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('closes on Escape anywhere and stops the event', () => {
    const onKeyDown = vi.fn();
    document.addEventListener('keydown', onKeyDown);
    render(<Test />);
    fireEvent.keyDown(document.body, { key: 'Tab' });
    act(() => screen.getByRole('button').focus());
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(onKeyDown).not.toHaveBeenCalledWith(expect.objectContaining({ key: 'Escape' }));
    document.removeEventListener('keydown', onKeyDown);
  });

  it('closes when the trigger is pressed', () => {
    render(<Test delay={0} />);
    usePointerModality();
    const button = screen.getByRole('button');
    hover(button);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.pointerDown(button, mouse);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('closes when a key is pressed on the trigger', () => {
    render(<Test />);
    fireEvent.keyDown(document.body, { key: 'Tab' });
    act(() => screen.getByRole('button').focus());
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('button'), { key: 'Enter' });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('stays open on press when shouldCloseOnPress is false', () => {
    render(<Test delay={0} shouldCloseOnPress={false} />);
    usePointerModality();
    const button = screen.getByRole('button');
    hover(button);
    fireEvent.pointerDown(button, mouse);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });

  it('does not open when isDisabled', () => {
    render(<Test delay={0} isDisabled />);
    usePointerModality();
    hover(screen.getByRole('button'));
    fireEvent.keyDown(document.body, { key: 'Tab' });
    act(() => screen.getByRole('button').focus());
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('only opens on focus when trigger="focus"', () => {
    render(<Test delay={0} trigger="focus" />);
    usePointerModality();
    hover(screen.getByRole('button'));
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.keyDown(document.body, { key: 'Tab' });
    act(() => screen.getByRole('button').focus());
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });

  it('waits for a pointer move before treating a hover as intentional during keyboard use', () => {
    render(<Test delay={0} />);
    fireEvent.keyDown(document.body, { key: 'Tab' });
    const button = screen.getByRole('button');
    hover(button);
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.pointerMove(button, mouse);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });

  it('supports controlled state and onOpenChange', () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(<Test isOpen={false} onOpenChange={onOpenChange} delay={0} />);
    usePointerModality();
    hover(screen.getByRole('button'));
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(screen.queryByRole('tooltip')).toBeNull();
    rerender(<Test isOpen onOpenChange={onOpenChange} delay={0} />);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });

  it('manages its own state when no state is passed', () => {
    function Internal() {
      const trigger = useTooltipTrigger({ delay: 0 });
      const { tooltipProps } = useTooltip({ id: trigger.tooltipId }, trigger.state);
      return (
        <>
          <button {...trigger.triggerProps}>Internal</button>
          {trigger.isOpen && <span {...tooltipProps}>Tip</span>}
        </>
      );
    }
    render(<Internal />);
    usePointerModality();
    hover(screen.getByRole('button'));
    expect(screen.getByRole('tooltip')).toHaveTextContent('Tip');
    expect(screen.getByRole('button')).toHaveAccessibleDescription('Tip');
  });
});
