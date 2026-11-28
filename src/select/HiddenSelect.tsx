/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { ComponentChildren } from 'preact';
import {
  useHiddenSelect,
  type AriaHiddenSelectProps,
  type HiddenSelectOption,
} from './useHiddenSelect';
import { useVisuallyHidden } from '../visually-hidden';

export interface HiddenSelectProps extends Omit<AriaHiddenSelectProps, 'label'> {
  options: HiddenSelectOption[];
  /** The label of the native select, so browser autofill can match the field. */
  label?: ComponentChildren;
}

/**
 * Renders a visually hidden native `<select>` that mirrors a custom select's value, so the value
 * participates in forms, browser autofill, form reset, and native constraint validation.
 */
export function HiddenSelect({ options, label, ...props }: HiddenSelectProps) {
  const { containerProps, selectProps } = useHiddenSelect({
    ...props,
    label: typeof label === 'string' ? label : undefined,
  });
  const { visuallyHiddenProps } = useVisuallyHidden({
    style: { position: 'fixed', top: 0, left: 0 },
  });
  const isMultiple = props.selectionMode === 'multiple';
  const selected = new Set(isMultiple ? props.selectedKeys : []);
  const { value, ...rest } = selectProps;
  return (
    <div {...visuallyHiddenProps} {...containerProps}>
      <label>
        {label}
        <select {...rest} value={isMultiple ? undefined : (value as string)}>
          <option label={' '} value="">
            {' '}
          </option>
          {options.map((option) => (
            <option
              disabled={option.isDisabled}
              key={option.key}
              selected={isMultiple ? selected.has(option.key) : undefined}
              value={option.key}
            >
              {option.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
