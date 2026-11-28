/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX } from '../preactTypes';

export interface AriaBreadcrumbsProps {
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
}

export function useBreadcrumbs(props: AriaBreadcrumbsProps = {}) {
  return {
    navProps: {
      id: props.id,
      'aria-label': props['aria-label'] ?? (props['aria-labelledby'] ? undefined : 'Breadcrumbs'),
      'aria-labelledby': props['aria-labelledby'],
      'aria-describedby': props['aria-describedby'],
    } satisfies JSX.HTMLAttributes<HTMLElement>,
  };
}

export type BreadcrumbCurrent =
  | 'page'
  | 'step'
  | 'location'
  | 'date'
  | 'time'
  | 'true'
  | 'false'
  | boolean;

export interface AriaBreadcrumbItemProps {
  /** Whether this item represents the current page. Current items are not interactive. */
  isCurrent?: boolean;
  /** The `aria-current` token for the current item. @default 'page' */
  'aria-current'?: BreadcrumbCurrent;
  isDisabled?: boolean;
  /** The element the item renders. Headings get no link semantics. @default 'a' */
  elementType?: string;
  autoFocus?: boolean;
}

export function useBreadcrumbItem(props: AriaBreadcrumbItemProps = {}) {
  const isHeading = /^h[1-6]$/.test(props.elementType ?? 'a');
  const isCurrent = props.isCurrent ?? false;
  return {
    itemProps: {
      'aria-current': isCurrent ? (props['aria-current'] ?? 'page') : undefined,
      'aria-disabled': !isHeading && (props.isDisabled || isCurrent) ? true : undefined,
      // The current item is not focusable, except when it must receive autofocus.
      tabIndex: isCurrent && props.autoFocus ? -1 : undefined,
    } satisfies JSX.HTMLAttributes<HTMLElement>,
    /** Whether the item should behave as a link (not current, not disabled, not a heading). */
    isInteractive: !isHeading && !isCurrent && !props.isDisabled,
  };
}
