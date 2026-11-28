/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject, TargetedMouseEvent } from '../preactTypes';
import { useFocusable, type FocusableOptions } from '../interactions/useFocusable';
import { usePress } from '../interactions/usePress';
import {
  shouldClientNavigate,
  useRouterContext,
  type RouterOptions,
} from '../navigation/RouterProvider';
import type { PressEvents } from '../types';
import { filterDOMProps } from '../utils/filterDOMProps';
import { mergeProps } from '../utils/mergeProps';

export interface AriaLinkProps extends PressEvents, FocusableOptions {
  /** Whether the link is disabled. */
  isDisabled?: boolean;
  /** The HTML element used to render the link, e.g. 'span'. @default 'a' */
  elementType?: keyof JSX.IntrinsicElements;
  /** A URL to link to. */
  href?: string;
  /** Hints at the human language of the linked URL. */
  hrefLang?: string;
  /** The target window for the link. */
  target?: string;
  /** The relationship between the linked resource and the current page. */
  rel?: string;
  /** Causes the browser to download the linked URL. A string may be provided to suggest a name. */
  download?: string | boolean;
  /** A space-separated list of URLs to ping when the link is followed. */
  ping?: string;
  /** How much of the referrer to send when following the link. */
  referrerPolicy?: JSX.AnchorHTMLAttributes<HTMLAnchorElement>['referrerPolicy'];
  /** Options for the configured client side router. */
  routerOptions?: RouterOptions;
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-details'?: string;
  /** Indicates whether this element represents the current item within a set of related items. */
  'aria-current'?: boolean | 'true' | 'false' | 'page' | 'step' | 'location' | 'date' | 'time';
  [dataAttribute: `data-${string}`]: unknown;
}

export type AriaLinkOptions = AriaLinkProps;

export interface LinkAria {
  /** Props for the link element. */
  linkProps: JSX.AnchorHTMLAttributes<HTMLAnchorElement>;
  /** Whether the link is currently pressed. */
  isPressed: boolean;
}

const LINK_DOM_PROPS = ['href', 'hrefLang', 'target', 'rel', 'download', 'ping', 'referrerPolicy'];

/**
 * Provides the behavior and accessibility implementation for a link component. A link allows a
 * user to navigate to another page or resource within a web page or application. Unmodified
 * same-origin activations are routed through the nearest `RouterProvider`.
 */
export function useLink(props: AriaLinkProps = {}, ref?: RefObject<Element>): LinkAria {
  const {
    elementType = 'a',
    onPress,
    onPressStart,
    onPressEnd,
    onPressUp,
    onPressChange,
    onClick,
    isDisabled,
  } = props;

  let elementProps: Record<string, unknown> = {};
  if (elementType !== 'a') {
    elementProps = { role: 'link', tabIndex: !isDisabled ? 0 : undefined };
  }

  const { focusableProps } = useFocusable(props, ref);
  const { pressProps, isPressed } = usePress({
    onPress,
    onPressStart,
    onPressEnd,
    onPressUp,
    onPressChange,
    onClick,
    isDisabled,
    ref,
  });
  const domProps = filterDOMProps(props, { labelable: true });
  const interactionHandlers = mergeProps<Record<string, unknown>>(
    focusableProps as Record<string, unknown>,
    pressProps as Record<string, unknown>,
  );
  const router = useRouterContext();
  const href = router.useHref(props.href ?? '');

  const routerLinkProps: Record<string, unknown> = {};
  for (const key of LINK_DOM_PROPS) {
    const value = (props as Record<string, unknown>)[key];
    if (value !== undefined) routerLinkProps[key] = key === 'href' ? href : value;
  }

  return {
    isPressed,
    linkProps: mergeProps<Record<string, unknown>>(domProps, routerLinkProps, {
      ...interactionHandlers,
      ...elementProps,
      'aria-disabled': isDisabled || undefined,
      'aria-current': props['aria-current'],
      onClick(event: TargetedMouseEvent<HTMLAnchorElement>) {
        (
          pressProps.onClick as ((event: TargetedMouseEvent<HTMLAnchorElement>) => void) | undefined
        )?.(event);
        const link = event.currentTarget;
        if (
          !router.isNative &&
          router.navigate &&
          link instanceof HTMLAnchorElement &&
          link.href &&
          !event.defaultPrevented &&
          shouldClientNavigate(link, event) &&
          props.href
        ) {
          event.preventDefault();
          router.navigate(props.href, props.routerOptions);
        }
      },
    }) as JSX.AnchorHTMLAttributes<HTMLAnchorElement>,
  };
}
