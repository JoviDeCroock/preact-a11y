import type { JSX } from '../preactTypes';
import { useMeter, type AriaMeterProps } from '../feedback/useMeter';
import { useProgressBar, type AriaProgressBarProps } from '../feedback/useProgressBar';
import { useSeparator, type SeparatorProps as AriaSeparatorProps } from '../feedback/useSeparator';

export interface ProgressBarProps
  extends
    AriaProgressBarProps,
    Omit<JSX.HTMLAttributes<HTMLDivElement>, keyof AriaProgressBarProps> {
  trackClassName?: string;
  labelClassName?: string;
  valueClassName?: string;
}

export function ProgressBar({
  label,
  value,
  minValue,
  maxValue,
  valueLabel: valueLabelProp,
  isIndeterminate,
  formatOptions,
  trackClassName,
  labelClassName,
  valueClassName,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  ...domProps
}: ProgressBarProps) {
  const { progressBarProps, labelProps, valueLabel, percentage } = useProgressBar({
    label,
    value,
    minValue,
    maxValue,
    valueLabel: valueLabelProp,
    isIndeterminate,
    formatOptions,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledby,
  });
  return (
    <div
      {...domProps}
      data-indeterminate={isIndeterminate || undefined}
      style={withPercentage(domProps.style, isIndeterminate ? undefined : percentage)}
    >
      {label != null && (
        <span {...labelProps} className={labelClassName}>
          {label}
        </span>
      )}
      {valueLabel != null && <span className={valueClassName}>{valueLabel}</span>}
      <div {...progressBarProps} className={trackClassName} />
    </div>
  );
}

export interface MeterProps
  extends AriaMeterProps, Omit<JSX.HTMLAttributes<HTMLDivElement>, keyof AriaMeterProps> {
  trackClassName?: string;
  labelClassName?: string;
  valueClassName?: string;
}

export function Meter({
  label,
  value,
  minValue,
  maxValue,
  valueLabel: valueLabelProp,
  formatOptions,
  trackClassName,
  labelClassName,
  valueClassName,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  ...domProps
}: MeterProps) {
  const { meterProps, labelProps, valueLabel, percentage } = useMeter({
    label,
    value,
    minValue,
    maxValue,
    valueLabel: valueLabelProp,
    formatOptions,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledby,
  });
  return (
    <div {...domProps} style={withPercentage(domProps.style, percentage)}>
      {label != null && (
        <span {...labelProps} className={labelClassName}>
          {label}
        </span>
      )}
      <span className={valueClassName}>{valueLabel}</span>
      <div {...meterProps} className={trackClassName} />
    </div>
  );
}

export type SeparatorComponentProps = Omit<AriaSeparatorProps, 'elementType'> &
  Omit<JSX.HTMLAttributes<HTMLElement>, keyof AriaSeparatorProps> & {
    /** Render a `div` instead of an `hr` (for example inside a toolbar or menu). @default 'hr' */
    elementType?: 'hr' | 'div' | 'li';
  };

export function Separator({
  orientation,
  elementType = 'hr',
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  ...domProps
}: SeparatorComponentProps) {
  const { separatorProps } = useSeparator({
    orientation,
    elementType,
    id,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledby,
  });
  const Element = elementType as 'hr';
  return (
    <Element
      {...(domProps as JSX.HTMLAttributes<HTMLHRElement>)}
      {...separatorProps}
      data-orientation={orientation ?? 'horizontal'}
    />
  );
}

/** Exposes the fill fraction as `--percentage` (0-100) for unstyled consumers to style. */
function withPercentage(
  style: JSX.HTMLAttributes<HTMLDivElement>['style'],
  percentage: number | undefined,
): JSX.HTMLAttributes<HTMLDivElement>['style'] {
  if (percentage == null) return style;
  const variable = { '--percentage': String(Math.round(percentage * 10000) / 100) };
  if (style == null) return variable;
  if (typeof style === 'string') return `${style};--percentage:${variable['--percentage']}`;
  return { ...(style as Record<string, string>), ...variable };
}
