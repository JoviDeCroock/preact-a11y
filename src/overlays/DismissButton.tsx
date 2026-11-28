/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { VisuallyHidden } from '../visually-hidden';

export interface DismissButtonProps {
  /** Called when the dismiss button is activated. */
  onDismiss?: () => void;
  /** The accessible label. @default 'Dismiss' */
  label?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  id?: string;
}

/**
 * A visually hidden button that lets screen reader users dismiss a modal or popup when there is no
 * visual affordance to do so. It is excluded from the Tab order, like React Aria's DismissButton.
 */
export function DismissButton({
  onDismiss,
  label,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  id,
}: DismissButtonProps) {
  const labelledBy =
    ariaLabelledby && (ariaLabel || label) && id ? `${id} ${ariaLabelledby}` : ariaLabelledby;
  return (
    <VisuallyHidden>
      <button
        aria-label={
          ariaLabelledby && !ariaLabel && !label ? undefined : (ariaLabel ?? label ?? 'Dismiss')
        }
        aria-labelledby={labelledBy}
        data-dismiss-button
        id={id}
        onClick={() => onDismiss?.()}
        style={{ width: '1px', height: '1px' }}
        tabIndex={-1}
        type="button"
      />
    </VisuallyHidden>
  );
}
