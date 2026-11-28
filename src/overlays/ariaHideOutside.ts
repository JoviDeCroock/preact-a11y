/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

export interface AriaHideOutsideOptions {
  /** Nothing above this element is hidden. Defaults to `document.body`. */
  root?: Element;
  /** Use `inert` instead of `aria-hidden` where the browser supports it. */
  shouldUseInert?: boolean;
}

const ALWAYS_VISIBLE_SELECTOR =
  '[data-live-announcer], [data-react-aria-top-layer], [data-preact-a11y-top-layer]';

function isAlwaysVisibleNode(node: Element): boolean {
  return (
    (node as HTMLElement).dataset?.liveAnnouncer === 'true' ||
    node.hasAttribute('data-react-aria-top-layer') ||
    node.hasAttribute('data-preact-a11y-top-layer')
  );
}

interface HiddenState {
  count: number;
  previousAriaHidden: string | null;
  usedInert: boolean;
}

// Ref counts for every hidden element. aria-hidden/inert is reverted when the count reaches zero.
const refCountMap = new WeakMap<Element, HiddenState>();

interface ObserverWrapper {
  visibleNodes: Set<Element>;
  hiddenNodes: Set<Element>;
  observe(): void;
  disconnect(): void;
}

const observerStack: ObserverWrapper[] = [];

function supportsInert(element: Element) {
  const view = element.ownerDocument.defaultView;
  return !!view && 'inert' in view.HTMLElement.prototype;
}

/**
 * Hides all elements in the DOM outside the given targets from screen readers using aria-hidden,
 * and returns a function to revert these changes. Elements added to the DOM while active are
 * hidden as well. Live announcers and top-layer elements (e.g. toasts) stay visible.
 */
export function ariaHideOutside(
  targets: Element[],
  options?: AriaHideOutsideOptions | Element,
): () => void {
  if (typeof document === 'undefined') return () => {};
  const opts: AriaHideOutsideOptions | undefined =
    options && typeof (options as Element).nodeType === 'number'
      ? { root: options as Element }
      : (options as AriaHideOutsideOptions | undefined);
  const root = opts?.root ?? targets[0]?.ownerDocument.body ?? document.body;
  const useInert = !!opts?.shouldUseInert && supportsInert(root);
  const visibleNodes = new Set<Element>(targets);
  const hiddenNodes = new Set<Element>();

  const isHidden = (element: Element) =>
    useInert && element instanceof HTMLElement
      ? element.inert
      : element.getAttribute('aria-hidden') === 'true';

  const walk = (walkRoot: Element) => {
    // Keep live announcer and top layer elements (e.g. toasts) visible.
    for (const element of walkRoot.querySelectorAll(ALWAYS_VISIBLE_SELECTOR)) {
      visibleNodes.add(element);
    }

    const acceptNode = (node: Element) => {
      // Skip targets, visible nodes, and children of already hidden nodes (aria-hidden is
      // recursive). Rows are an exception: VoiceOver on iOS does not hide cells of hidden rows.
      const parent = node.parentElement;
      if (
        hiddenNodes.has(node) ||
        visibleNodes.has(node) ||
        (parent && hiddenNodes.has(parent) && parent.getAttribute('role') !== 'row')
      ) {
        return NodeFilter.FILTER_REJECT;
      }
      // Skip this node but continue into children if one of the targets is inside it.
      for (const target of visibleNodes) {
        if (node.contains(target)) return NodeFilter.FILTER_SKIP;
      }
      return NodeFilter.FILTER_ACCEPT;
    };

    const walker = walkRoot.ownerDocument.createTreeWalker(walkRoot, NodeFilter.SHOW_ELEMENT, {
      acceptNode: (node) => acceptNode(node as Element),
    });

    // TreeWalker does not include the root.
    const acceptRoot = acceptNode(walkRoot);
    if (acceptRoot === NodeFilter.FILTER_ACCEPT) hide(walkRoot);
    if (acceptRoot !== NodeFilter.FILTER_REJECT) {
      let node = walker.nextNode() as Element | null;
      while (node != null) {
        hide(node);
        node = walker.nextNode() as Element | null;
      }
    }
  };

  const hide = (node: Element) => {
    const state = refCountMap.get(node);
    // Already hidden by someone else: leave it alone.
    if (!state && isHidden(node)) return;
    if (state) {
      state.count++;
    } else {
      const usedInert = useInert && node instanceof HTMLElement;
      refCountMap.set(node, {
        count: 1,
        previousAriaHidden: node.getAttribute('aria-hidden'),
        usedInert,
      });
      if (usedInert) (node as HTMLElement).inert = true;
      else node.setAttribute('aria-hidden', 'true');
    }
    hiddenNodes.add(node);
  };

  // Only the most recent call observes the DOM; pause the previous one.
  observerStack.at(-1)?.disconnect();

  walk(root);

  const observer =
    typeof MutationObserver === 'undefined'
      ? null
      : new MutationObserver((changes) => {
          for (const change of changes) {
            if (change.type !== 'childList') continue;
            // Hide new children unless they were added inside a target or an already hidden node.
            if (
              change.target.isConnected &&
              ![...visibleNodes, ...hiddenNodes].some((node) => node.contains(change.target))
            ) {
              for (const node of change.addedNodes) {
                if (!(node instanceof Element)) continue;
                if (isAlwaysVisibleNode(node)) visibleNodes.add(node);
                else walk(node);
              }
            }
          }
        });

  observer?.observe(root, { childList: true, subtree: true });

  const wrapper: ObserverWrapper = {
    visibleNodes,
    hiddenNodes,
    observe() {
      observer?.observe(root, { childList: true, subtree: true });
    },
    disconnect() {
      observer?.disconnect();
    },
  };
  observerStack.push(wrapper);

  let restored = false;
  return () => {
    if (restored) return;
    restored = true;
    observer?.disconnect();

    for (const node of hiddenNodes) {
      const state = refCountMap.get(node);
      if (!state) continue;
      if (state.count > 1) {
        state.count--;
        continue;
      }
      if (state.usedInert) {
        (node as HTMLElement).inert = false;
      } else if (state.previousAriaHidden == null) {
        node.removeAttribute('aria-hidden');
      } else {
        node.setAttribute('aria-hidden', state.previousAriaHidden);
      }
      refCountMap.delete(node);
    }

    // Remove this observer from the stack and resume the previous one.
    if (wrapper === observerStack.at(-1)) {
      observerStack.pop();
      observerStack.at(-1)?.observe();
    } else {
      const index = observerStack.indexOf(wrapper);
      if (index >= 0) observerStack.splice(index, 1);
    }
  };
}

/**
 * Keeps an element visible to assistive technology while the most recent `ariaHideOutside`
 * call is active, e.g. a non-modal popover opened from a modal dialog.
 */
export function keepVisible(element: Element): (() => void) | undefined {
  const observer = observerStack.at(-1);
  if (observer && !observer.visibleNodes.has(element)) {
    observer.visibleNodes.add(element);
    return () => {
      observer.visibleNodes.delete(element);
    };
  }
  return undefined;
}
