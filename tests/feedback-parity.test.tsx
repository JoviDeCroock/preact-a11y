import { render, renderHook, screen } from '@testing-library/preact';
import { describe, expect, it } from 'vitest';
import { I18nProvider, useMeter, useProgressBar, useSeparator } from '../src';
import { Meter, ProgressBar, Separator } from '../src/components';

describe('useProgressBar', () => {
  it('has sensible defaults', () => {
    const { progressBarProps } = renderHook(() => useProgressBar()).result.current;
    expect(progressBarProps).toMatchObject({
      role: 'progressbar',
      'aria-valuemin': 0,
      'aria-valuemax': 100,
      'aria-valuenow': 0,
      'aria-valuetext': '0%',
    });
  });

  it('labels the bar with a span label', () => {
    const { progressBarProps, labelProps } = renderHook(() =>
      useProgressBar({ label: 'Loading', value: 25 }),
    ).result.current;
    expect(progressBarProps['aria-labelledby']).toBe(labelProps.id);
    expect(labelProps.htmlFor).toBeUndefined();
    expect(progressBarProps['aria-valuetext']).toBe('25%');
  });

  it('keeps the range but omits the value when indeterminate', () => {
    const { progressBarProps, valueLabel } = renderHook(() =>
      useProgressBar({ isIndeterminate: true, value: 50 }),
    ).result.current;
    expect(progressBarProps['aria-valuemin']).toBe(0);
    expect(progressBarProps['aria-valuemax']).toBe(100);
    expect(progressBarProps['aria-valuenow']).toBeUndefined();
    expect(progressBarProps['aria-valuetext']).toBeUndefined();
    expect(valueLabel).toBeUndefined();
  });

  it('formats the raw value when formatOptions is not a percentage', () => {
    const { progressBarProps } = renderHook(() =>
      useProgressBar({
        value: 30,
        maxValue: 60,
        formatOptions: { style: 'currency', currency: 'USD' },
      }),
    ).result.current;
    expect(progressBarProps['aria-valuetext']).toBe('$30.00');
  });

  it('formats the value label with the active locale', () => {
    const { result } = renderHook(() => useProgressBar({ value: 50 }), {
      wrapper: ({ children }) => <I18nProvider locale="de-DE">{children}</I18nProvider>,
    });
    expect(result.current.progressBarProps['aria-valuetext']).toMatch(/^50\s%$/);
  });

  it('uses a custom value label', () => {
    const { progressBarProps } = renderHook(() =>
      useProgressBar({ value: 25, valueLabel: '1 of 4' }),
    ).result.current;
    expect(progressBarProps['aria-valuetext']).toBe('1 of 4');
  });

  it('handles an empty range', () => {
    const { progressBarProps, percentage } = renderHook(() =>
      useProgressBar({ value: 5, minValue: 5, maxValue: 5 }),
    ).result.current;
    expect(percentage).toBe(0);
    expect(progressBarProps['aria-valuetext']).toBe('0%');
  });
});

describe('ProgressBar and Meter components', () => {
  it('renders a custom range and exposes the percentage', () => {
    const { container } = render(
      <ProgressBar label="Loading" maxValue={200} minValue={100} value={150} />,
    );
    const bar = screen.getByRole('progressbar', { name: 'Loading' });
    expect(bar).toHaveAttribute('aria-valuenow', '150');
    expect(bar).toHaveAttribute('aria-valuetext', '50%');
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect((container.firstChild as HTMLElement).style.getPropertyValue('--percentage')).toBe('50');
  });

  it('shows a custom value label while indeterminate', () => {
    render(<ProgressBar aria-label="Sync" isIndeterminate valueLabel="Connecting" />);
    expect(screen.getByText('Connecting')).toBeInTheDocument();
    const bar = screen.getByRole('progressbar', { name: 'Sync' });
    expect(bar).not.toHaveAttribute('aria-valuenow');
    expect(bar.parentElement).toHaveAttribute('data-indeterminate', 'true');
  });

  it('renders a meter with formatted values', () => {
    render(
      <Meter formatOptions={{ style: 'unit', unit: 'megabyte' }} label="Storage" value={40} />,
    );
    const meter = screen.getByRole('meter', { name: 'Storage' });
    expect(meter).toHaveAttribute('aria-valuenow', '40');
    expect(meter).toHaveAttribute('aria-valuetext', '40 MB');
  });

  it('ignores an indeterminate prop on useMeter', () => {
    const { meterProps } = renderHook(() =>
      useMeter({ value: 10, ...({ isIndeterminate: true } as object) }),
    ).result.current;
    expect(meterProps['aria-valuenow']).toBe(10);
  });
});

describe('Separator', () => {
  it('does not add a redundant role or orientation to a horizontal hr', () => {
    const { separatorProps } = renderHook(() => useSeparator({ elementType: 'hr' })).result.current;
    expect(separatorProps.role).toBeUndefined();
    expect(separatorProps['aria-orientation']).toBeUndefined();
  });

  it('adds the separator role to non-hr elements', () => {
    render(<Separator aria-label="Section break" elementType="div" />);
    const separator = screen.getByRole('separator', { name: 'Section break' });
    expect(separator.tagName).toBe('DIV');
    expect(separator).not.toHaveAttribute('aria-orientation');
    expect(separator).toHaveAttribute('data-orientation', 'horizontal');
  });

  it('marks vertical separators', () => {
    render(<Separator orientation="vertical" />);
    const separator = screen.getByRole('separator');
    expect(separator.tagName).toBe('HR');
    expect(separator).toHaveAttribute('aria-orientation', 'vertical');
    expect(separator).toHaveAttribute('data-orientation', 'vertical');
  });

  it('keeps implicit semantics for a default hr', () => {
    render(<Separator />);
    const separator = screen.getByRole('separator');
    expect(separator).not.toHaveAttribute('role');
  });
});
