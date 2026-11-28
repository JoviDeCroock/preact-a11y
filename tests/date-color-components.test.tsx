import { act, fireEvent, render, screen } from '@testing-library/preact';
import { describe, expect, it, vi } from 'vitest';
import { Calendar, RangeCalendar } from '../src/components/Calendar';
import {
  ColorArea,
  ColorField,
  ColorSlider,
  ColorSwatch,
  ColorWheel,
} from '../src/components/Color';

const flush = () =>
  act(async () => {
    await Promise.resolve();
  });

describe('Calendar component', () => {
  it('renders a labelled grid and selects by click', () => {
    const onChange = vi.fn();
    render(
      <Calendar
        aria-label="Event"
        defaultFocusedValue={{ year: 2026, month: 8, day: 1 }}
        onChange={onChange}
      />,
    );
    expect(screen.getByRole('grid')).toBeTruthy();
    expect(screen.getByRole('heading').textContent).toMatch(/August 2026/);
    const day = screen.getByRole('button', { name: /August 12, 2026/ });
    fireEvent.click(day);
    expect(onChange).toHaveBeenCalledWith({ year: 2026, month: 8, day: 12 });
    expect(day.getAttribute('data-selected')).toBe('true');
  });

  it('pages with the next button and keyboard', async () => {
    render(<Calendar aria-label="Event" defaultValue={{ year: 2026, month: 8, day: 31 }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByRole('heading').textContent).toMatch(/September 2026/);
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    const selected = screen.getByRole('button', { name: /August 31, 2026/ });
    selected.focus();
    fireEvent.keyDown(selected, { key: 'ArrowRight' });
    await flush();
    expect(screen.getByRole('heading').textContent).toMatch(/September 2026/);
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/September 1, 2026/);
  });

  it('disables dates outside min/max', () => {
    render(
      <Calendar
        aria-label="Event"
        defaultFocusedValue={{ year: 2026, month: 8, day: 10 }}
        maxValue={{ year: 2026, month: 8, day: 20 }}
        minValue={{ year: 2026, month: 8, day: 5 }}
      />,
    );
    expect(
      screen.getByRole('button', { name: /August 21, 2026/ }).getAttribute('aria-disabled'),
    ).toBe('true');
    expect(screen.getByRole('button', { name: 'Next month' }).hasAttribute('disabled')).toBe(true);
  });
});

describe('RangeCalendar component', () => {
  it('selects a range with two clicks', () => {
    const onChange = vi.fn();
    const { container } = render(
      <RangeCalendar
        aria-label="Trip"
        defaultFocusedValue={{ year: 2026, month: 8, day: 1 }}
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /August 10, 2026/ }));
    fireEvent.click(screen.getByRole('button', { name: /August 14, 2026/ }));
    expect(onChange).toHaveBeenCalledWith({
      start: { year: 2026, month: 8, day: 10 },
      end: { year: 2026, month: 8, day: 14 },
    });
    expect(container.querySelectorAll('[data-selected]').length).toBe(5);
  });
});

describe('Color components', () => {
  it('names a ColorSwatch', () => {
    render(<ColorSwatch color="#ff0000" />);
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/red/);
    expect(screen.getByRole('img').getAttribute('data-color')).toBe('#FF0000FF');
  });

  it('runs an uncontrolled ColorSlider', () => {
    const onChange = vi.fn();
    render(<ColorSlider channel="hue" defaultValue="hsl(10, 100%, 50%)" onChange={onChange} />);
    const input = screen.getByRole('slider');
    fireEvent.keyDown(input, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenCalled();
    expect((screen.getByRole('slider') as HTMLInputElement).value).toBe('11');
  });

  it('renders ColorArea inputs and ColorWheel', () => {
    render(
      <>
        <ColorArea defaultValue="hsb(0, 50%, 50%)" />
        <ColorWheel defaultValue="hsl(120, 100%, 50%)" />
      </>,
    );
    // ColorArea keeps a single tab stop; the inactive axis input is aria-hidden.
    expect(screen.getAllByRole('slider').length).toBe(2);
    expect(document.querySelectorAll('input[type="range"]').length).toBe(3);
    const wheel = screen.getByRole('slider', { name: 'Hue' });
    fireEvent.keyDown(wheel, { key: 'ArrowRight' });
    expect((wheel as HTMLInputElement).value).toBe('121');
  });

  it('commits a ColorField on blur', () => {
    const onChange = vi.fn();
    render(<ColorField label="Color" onChange={onChange} />);
    const input = screen.getByRole('textbox', { name: 'Color' });
    fireEvent.input(input, { target: { value: 'rgb(255, 0, 0)' } });
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalled();
    expect((input as HTMLInputElement).value).toBe('#FF0000');
  });
});
