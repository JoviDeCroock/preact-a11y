/*
 * Copyright 2023 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { createContext } from 'preact';
import type { ComponentChildren } from 'preact';
import { useContext, useMemo } from 'preact/hooks';
import { openLink, type LinkModifiers } from '../utils/openLink';

export { openLink, type LinkModifiers };

export interface RouterOptions {
  replace?: boolean;
  state?: unknown;
  [key: string]: unknown;
}

export interface RouterProviderProps {
  navigate: (path: string, options?: RouterOptions) => void;
  useHref?: (href: string) => string;
  children: ComponentChildren;
}

export interface Router {
  isNative: boolean;
  navigate?: RouterProviderProps['navigate'];
  /** Opens `href` for `target` (an anchor, or an element with `data-href`). */
  open(target: Element, modifiers: LinkModifiers, href: string, options?: RouterOptions): void;
  useHref: (href: string) => string;
}

export interface LinkDOMProps {
  href?: string;
  target?: string;
  rel?: string;
  download?: boolean | string;
  ping?: string;
  referrerPolicy?: string;
  routerOptions?: RouterOptions;
}

const identity = (href: string) => href;

const nativeRouter: Router = {
  isNative: true,
  open: (target, modifiers) => getSyntheticLink(target, (link) => openLink(link, modifiers)),
  useHref: identity,
};

const RouterContext = /* @__PURE__ */ createContext<Router>(nativeRouter);

/** Connects Preact A11y links to a client-side router while preserving native link semantics. */
export function RouterProvider({ children, navigate, useHref }: RouterProviderProps) {
  const value = useMemo<Router>(
    () => ({
      isNative: false,
      navigate,
      open(target, modifiers, href, options) {
        getSyntheticLink(target, (link) => {
          if (shouldClientNavigate(link, modifiers)) navigate(href, options);
          else openLink(link, modifiers);
        });
      },
      useHref: useHref ?? identity,
    }),
    [navigate, useHref],
  );
  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter(): Router {
  return useContext(RouterContext);
}

/** @deprecated Use `useRouter`. */
export const useRouterContext = useRouter;

/**
 * Whether activating `link` with the given modifiers should be handled by the client router:
 * same-origin, same-window, not a download, and no modifier that requests a new tab, window or
 * download.
 */
export function shouldClientNavigate(link: HTMLAnchorElement, modifiers: LinkModifiers) {
  // Read the attribute: Firefox reports `link.target` as "_parent" inside iframes.
  const target = link.getAttribute('target');
  let origin: string;
  try {
    origin = new URL(link.href, link.ownerDocument.baseURI).origin;
  } catch {
    return false;
  }
  return (
    (!target || target === '_self') &&
    origin === link.ownerDocument.location.origin &&
    !link.hasAttribute('download') &&
    !modifiers.metaKey &&
    !modifiers.ctrlKey &&
    !modifiers.altKey &&
    !modifiers.shiftKey
  );
}

/** Whether a synthetic `openLink` click is being dispatched. Link handlers can skip it. */
export function isOpeningLink() {
  return openLink.isOpening;
}

function getSyntheticLink(target: Element, open: (link: HTMLAnchorElement) => void) {
  if (target instanceof HTMLAnchorElement) {
    open(target);
    return;
  }
  const href = target.getAttribute('data-href');
  if (href == null) return;
  const link = target.ownerDocument.createElement('a');
  link.href = href;
  const linkTarget = target.getAttribute('data-target');
  if (linkTarget) link.target = linkTarget;
  const rel = target.getAttribute('data-rel');
  if (rel) link.rel = rel;
  const download = target.getAttribute('data-download');
  if (download != null) link.download = download;
  const ping = target.getAttribute('data-ping');
  if (ping) link.ping = ping;
  const referrerPolicy = target.getAttribute('data-referrer-policy');
  if (referrerPolicy) link.referrerPolicy = referrerPolicy;
  target.appendChild(link);
  try {
    open(link);
  } finally {
    link.remove();
  }
}

/**
 * Props that let a non-anchor element (for example a menu item or row) act as a link through
 * `router.open`. The router's `useHref` is applied to `href`.
 */
export function useSyntheticLinkProps(props: LinkDOMProps): Record<string, string | undefined> {
  const router = useRouter();
  const href = router.useHref(props.href ?? '');
  return {
    'data-href': props.href ? href : undefined,
    'data-target': props.target,
    'data-rel': props.rel,
    'data-download':
      props.download === true ? '' : props.download === false ? undefined : props.download,
    'data-ping': props.ping,
    'data-referrer-policy': props.referrerPolicy,
  };
}

/** Returns the defined link DOM props, with `href` resolved through the router's `useHref`. */
export function useLinkProps(props?: LinkDOMProps): Omit<LinkDOMProps, 'routerOptions'> {
  const router = useRouter();
  const href = router.useHref(props?.href ?? '');
  const result: Record<string, unknown> = {};
  if (props) {
    for (const key of ['href', 'target', 'rel', 'download', 'ping', 'referrerPolicy'] as const) {
      if (props[key] !== undefined) result[key] = key === 'href' ? href : props[key];
    }
  }
  return result as Omit<LinkDOMProps, 'routerOptions'>;
}

/**
 * Click handler helper for anchors: when a client router is present and the click should
 * navigate in-app, prevents the native navigation and calls the router instead.
 */
export function handleLinkClick(
  event: MouseEvent,
  router: Router,
  href: string | undefined,
  options?: RouterOptions,
) {
  const link = event.currentTarget;
  if (
    !router.isNative &&
    link instanceof HTMLAnchorElement &&
    link.href &&
    !event.defaultPrevented &&
    shouldClientNavigate(link, event) &&
    href
  ) {
    event.preventDefault();
    router.open(link, event, href, options);
  }
}
