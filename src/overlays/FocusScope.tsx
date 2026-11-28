/*
 * Copyright 2020, 2025 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { createContext } from 'preact';
import type { ComponentChildren } from 'preact';
import type { JSX, RefObject } from '../preactTypes';
import { useContext, useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import {
  focusSafely,
  getFocusableTreeWalker,
  getInteractionModality,
  isElementInScope,
  lastNode,
  setupModalityListeners,
  type Modality,
} from './focusUtils';
import { cancelFrame, requestFrame } from '../utils/animationFrame';

export { getFocusableTreeWalker } from './focusUtils';

type FocusableElement = HTMLElement;

export type FocusScopeRestoreFocus =
  | boolean
  | RefObject<FocusableElement | null>
  | ((details: {
      modality: Modality | null;
      defaultTarget: FocusableElement | null;
    }) => FocusableElement | boolean | null);

export interface FocusScopeProps {
  children: ComponentChildren;
  /** Whether to contain focus inside the scope, so users cannot move focus outside. */
  contain?: boolean;
  /**
   * Whether to restore focus back to the element that was focused when the scope mounted, after
   * the scope unmounts. Pass a ref to restore focus to that element instead, or a function to
   * choose at restore time.
   */
  restoreFocus?: FocusScopeRestoreFocus;
  /** Whether to auto focus the first focusable element in the focus scope on mount. */
  autoFocus?: boolean;
  /**
   * When provided, children are wrapped in a `<div data-focus-scope>` with this class.
   * Without `className`/`style`, FocusScope renders no wrapper element.
   */
  className?: string;
  style?: JSX.CSSProperties;
}

export interface FocusManagerOptions {
  /** The element to start searching from. The currently focused element by default. */
  from?: Element;
  /** Whether to only include tabbable elements, or all focusable elements. */
  tabbable?: boolean;
  /** Whether focus should wrap around when it reaches the end of the scope. */
  wrap?: boolean;
  /** A callback that determines whether the given element is focused. */
  accept?: (node: Element) => boolean;
}

export interface FocusManager {
  focusNext(options?: FocusManagerOptions): FocusableElement | null;
  focusPrevious(options?: FocusManagerOptions): FocusableElement | null;
  focusFirst(options?: FocusManagerOptions): FocusableElement | null;
  focusLast(options?: FocusManagerOptions): FocusableElement | null;
}

type ScopeRef = RefObject<Element[] | null> | null;

interface FocusContextValue {
  focusManager: FocusManager;
  parentNode: TreeNode | null;
}

const FocusContext = /* @__PURE__ */ createContext<FocusContextValue | null>(null);
const RESTORE_FOCUS_EVENT = 'react-aria-focus-scope-restore';
const TOP_LAYER_SELECTOR = '[data-react-aria-top-layer], [data-preact-a11y-top-layer]';

let activeScope: ScopeRef = null;

function getActiveElement(doc: Document = document): Element | null {
  let active = doc.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
}

function getOwnerDocument(node: Node | null | undefined): Document {
  return node?.ownerDocument ?? document;
}

function useEffectEvent<T extends (...args: never[]) => unknown>(fn: T): T {
  const ref = useRef(fn);
  ref.current = fn;
  return useMemo(() => ((...args: never[]) => ref.current(...args)) as T, []);
}

/**
 * A FocusScope manages focus for its descendants. It supports containing focus inside the scope,
 * restoring focus to the previously focused element on unmount, and auto focusing children on
 * mount. It also provides a focus manager to move focus programmatically.
 */
export function FocusScope(props: FocusScopeProps) {
  const { children, contain, restoreFocus, autoFocus, className, style } = props;
  const startRef = useRef<HTMLSpanElement>(null);
  const endRef = useRef<HTMLSpanElement>(null);
  const scopeRef = useRef<Element[] | null>([]);
  const { parentNode } = useContext(FocusContext) || {};

  // Create a tree node here so we can add children to it even before it is added to the tree.
  const node = useMemo(() => new TreeNode({ scopeRef }), [scopeRef]);

  useLayoutEffect(() => {
    // If a new scope mounts outside the active scope (e.g. a dialog opened from a menu), use the
    // active scope as the parent instead of the parent from context.
    let parent = parentNode || focusScopeTree.root;
    if (
      focusScopeTree.getTreeNode(parent.scopeRef) &&
      activeScope &&
      !isAncestorScope(activeScope, parent.scopeRef)
    ) {
      const activeNode = focusScopeTree.getTreeNode(activeScope);
      if (activeNode) parent = activeNode;
    }
    parent.addChild(node);
    focusScopeTree.addNode(node);
  }, [node, parentNode]);

  useLayoutEffect(() => {
    const treeNode = focusScopeTree.getTreeNode(scopeRef);
    if (treeNode) treeNode.contain = !!contain;
  }, [contain]);

  useLayoutEffect(() => {
    // Find all rendered nodes between the sentinels and add them to the scope.
    let current = startRef.current?.nextSibling as Element | null | undefined;
    const nodes: Element[] = [];
    const stopPropagation = (event: Event) => event.stopPropagation();
    while (current && current !== endRef.current) {
      nodes.push(current);
      // Stop the custom restore focus event from propagating to parent focus scopes.
      current.addEventListener(RESTORE_FOCUS_EVENT, stopPropagation);
      current = current.nextSibling as Element | null;
    }
    scopeRef.current = nodes;
    return () => {
      for (const item of nodes) item.removeEventListener(RESTORE_FOCUS_EVENT, stopPropagation);
    };
  });

  useActiveScopeTracker(scopeRef, !!restoreFocus, contain);
  useFocusContainment(scopeRef, contain);
  useRestoreFocus(scopeRef, restoreFocus, contain);
  useAutoFocus(scopeRef, autoFocus);

  // This needs to be an effect so that activeScope is updated after the FocusScope tree is complete.
  useEffect(() => {
    const activeElement = getActiveElement(getOwnerDocument(scopeRef.current?.[0]));
    let scope: TreeNode | null = null;
    if (isElementInScope(activeElement, scopeRef.current)) {
      // Find the bottom-most scope that contains the active element.
      for (const treeNode of focusScopeTree.traverse()) {
        if (treeNode.scopeRef && isElementInScope(activeElement, treeNode.scopeRef.current)) {
          scope = treeNode;
        }
      }
      if (scope === focusScopeTree.getTreeNode(scopeRef)) activeScope = scope.scopeRef;
    }
  }, [scopeRef]);

  // Remove the tree node synchronously before the deferred restore in useRestoreFocus runs.
  useLayoutEffect(
    () => () => {
      const parentScope = focusScopeTree.getTreeNode(scopeRef)?.parent?.scopeRef ?? null;
      if (
        (scopeRef === activeScope || isAncestorScope(scopeRef, activeScope)) &&
        (!parentScope || focusScopeTree.getTreeNode(parentScope))
      ) {
        activeScope = parentScope;
      }
      focusScopeTree.removeTreeNode(scopeRef);
    },
    [scopeRef],
  );

  const focusManager = useMemo(() => createFocusManagerForScope(scopeRef), []);
  const value = useMemo(() => ({ focusManager, parentNode: node }), [node, focusManager]);

  return (
    <FocusContext.Provider value={value}>
      <span data-focus-scope-start="" hidden ref={startRef} />
      {className !== undefined || style !== undefined ? (
        <div className={className} data-focus-scope="" style={style}>
          {children}
        </div>
      ) : (
        children
      )}
      <span data-focus-scope-end="" hidden ref={endRef} />
    </FocusContext.Provider>
  );
}

/** Returns the focus manager belonging to the nearest parent FocusScope. */
export function useFocusManager(): FocusManager | undefined {
  return useContext(FocusContext)?.focusManager;
}

function startSentinel(scope: Element[]) {
  return scope[0]!.previousElementSibling as Element;
}

function endSentinel(scope: Element[]) {
  return scope.at(-1)!.nextElementSibling as Element;
}

function getScopeRoot(scope: Element[]) {
  return scope[0]!.parentElement!;
}

function createFocusManagerForScope(scopeRef: RefObject<Element[] | null>): FocusManager {
  return {
    focusNext(opts = {}) {
      const scope = scopeRef.current;
      if (!scope?.length) return null;
      const { from, tabbable, wrap, accept } = opts;
      const node = from || getActiveElement(getOwnerDocument(scope[0]));
      const sentinel = startSentinel(scope);
      const walker = getFocusableTreeWalker(getScopeRoot(scope), { tabbable, accept }, scope);
      walker.currentNode = node && isElementInScope(node, scope) ? node : sentinel;
      let nextNode = walker.nextNode() as FocusableElement | null;
      if (!nextNode && wrap) {
        walker.currentNode = sentinel;
        nextNode = walker.nextNode() as FocusableElement | null;
      }
      if (nextNode) focusElement(nextNode, true);
      return nextNode;
    },
    focusPrevious(opts = {}) {
      const scope = scopeRef.current;
      if (!scope?.length) return null;
      const { from, tabbable, wrap, accept } = opts;
      const node = from || getActiveElement(getOwnerDocument(scope[0]));
      const sentinel = endSentinel(scope);
      const walker = getFocusableTreeWalker(getScopeRoot(scope), { tabbable, accept }, scope);
      walker.currentNode = node && isElementInScope(node, scope) ? node : sentinel;
      let previousNode = walker.previousNode() as FocusableElement | null;
      if (!previousNode && wrap) {
        walker.currentNode = sentinel;
        previousNode = walker.previousNode() as FocusableElement | null;
      }
      if (previousNode) focusElement(previousNode, true);
      return previousNode;
    },
    focusFirst(opts = {}) {
      const scope = scopeRef.current;
      if (!scope?.length) return null;
      const { tabbable, accept } = opts;
      const walker = getFocusableTreeWalker(getScopeRoot(scope), { tabbable, accept }, scope);
      walker.currentNode = startSentinel(scope);
      const nextNode = walker.nextNode() as FocusableElement | null;
      if (nextNode) focusElement(nextNode, true);
      return nextNode;
    },
    focusLast(opts = {}) {
      const scope = scopeRef.current;
      if (!scope?.length) return null;
      const { tabbable, accept } = opts;
      const walker = getFocusableTreeWalker(getScopeRoot(scope), { tabbable, accept }, scope);
      walker.currentNode = endSentinel(scope);
      const previousNode = walker.previousNode() as FocusableElement | null;
      if (previousNode) focusElement(previousNode, true);
      return previousNode;
    },
  };
}

function shouldContainFocus(scopeRef: ScopeRef) {
  let scope = focusScopeTree.getTreeNode(activeScope);
  while (scope && scope.scopeRef !== scopeRef) {
    if (scope.contain) return false;
    scope = scope.parent;
  }
  return true;
}

function useFocusContainment(scopeRef: RefObject<Element[] | null>, contain?: boolean) {
  const focusedNode = useRef<FocusableElement | undefined>(undefined);
  const raf = useRef<number | undefined>(undefined);

  useLayoutEffect(() => {
    const scope = scopeRef.current;
    if (!contain) {
      // Cancel any pending attempt to pull focus back into the scope.
      if (raf.current) {
        cancelFrame(raf.current);
        raf.current = undefined;
      }
      return;
    }

    const ownerDocument = getOwnerDocument(scope?.[0]);

    // Handle the Tab key to contain focus within the scope.
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== 'Tab' ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        !shouldContainFocus(scopeRef) ||
        event.isComposing
      ) {
        return;
      }

      const focusedElement = getActiveElement(ownerDocument);
      const currentScope = scopeRef.current;
      if (
        !currentScope?.length ||
        !focusedElement ||
        !isElementInScope(focusedElement, currentScope)
      ) {
        return;
      }

      const walker = getFocusableTreeWalker(
        getScopeRoot(currentScope),
        { tabbable: true },
        currentScope,
      );
      walker.currentNode = focusedElement;
      let nextElement = (
        event.shiftKey ? walker.previousNode() : walker.nextNode()
      ) as FocusableElement | null;
      if (!nextElement) {
        walker.currentNode = event.shiftKey
          ? endSentinel(currentScope)
          : startSentinel(currentScope);
        nextElement = (
          event.shiftKey ? walker.previousNode() : walker.nextNode()
        ) as FocusableElement | null;
      }

      event.preventDefault();
      if (nextElement) {
        focusElement(nextElement, true);
        if (nextElement instanceof HTMLInputElement) nextElement.select();
      }
    };

    const onFocus = (event: FocusEvent) => {
      const target = event.target as Element;
      // Focusing an element in a child scope of the active scope makes the child active.
      // Moving out of the active scope to an ancestor is not allowed.
      if (
        (!activeScope || isAncestorScope(activeScope, scopeRef)) &&
        isElementInScope(target, scopeRef.current)
      ) {
        activeScope = scopeRef;
        focusedNode.current = target as FocusableElement;
      } else if (shouldContainFocus(scopeRef) && !isElementInChildScope(target, scopeRef)) {
        // Focus moved outside the active scope (e.g. the user tabbed in from the address bar):
        // restore focus to the previously focused node or the first tabbable element.
        if (focusedNode.current) {
          focusElement(focusedNode.current);
        } else if (activeScope?.current) {
          focusFirstInScope(activeScope.current);
        }
      } else if (shouldContainFocus(scopeRef)) {
        focusedNode.current = target as FocusableElement;
      }
    };

    const onBlur = (event: FocusEvent) => {
      if (raf.current) cancelFrame(raf.current);
      raf.current = requestFrame(() => {
        raf.current = undefined;
        // Use activeElement instead of relatedTarget so we can tell if the user clicked into an
        // iframe or on a non-focusable area.
        const activeElement = getActiveElement(ownerDocument);
        if (
          activeElement &&
          shouldContainFocus(scopeRef) &&
          !isElementInChildScope(activeElement, scopeRef)
        ) {
          activeScope = scopeRef;
          const target = event.target as FocusableElement | null;
          if (target?.isConnected) {
            focusedNode.current = target;
            focusElement(target);
          } else if (activeScope.current) {
            focusFirstInScope(activeScope.current);
          }
        }
      });
    };

    ownerDocument.addEventListener('keydown', onKeyDown, false);
    ownerDocument.addEventListener('focusin', onFocus, false);
    scope?.forEach((element) => element.addEventListener('focusin', onFocus as EventListener));
    scope?.forEach((element) => element.addEventListener('focusout', onBlur as EventListener));
    return () => {
      ownerDocument.removeEventListener('keydown', onKeyDown, false);
      ownerDocument.removeEventListener('focusin', onFocus, false);
      scope?.forEach((element) => element.removeEventListener('focusin', onFocus as EventListener));
      scope?.forEach((element) => element.removeEventListener('focusout', onBlur as EventListener));
    };
  }, [scopeRef, contain]);

  useLayoutEffect(
    () => () => {
      if (raf.current) cancelFrame(raf.current);
    },
    [raf],
  );
}

function isElementInAnyScope(element: Element) {
  return isElementInChildScope(element);
}

function isElementInChildScope(element: Element | null | undefined, scope: ScopeRef = null) {
  if (!element) return false;
  // Elements within a top layer (e.g. toasts) may always receive focus.
  if (element instanceof Element && element.closest(TOP_LAYER_SELECTOR)) return true;

  // node.contains covers child scopes that are also DOM children, but not scopes in portals.
  for (const { scopeRef: s } of focusScopeTree.traverse(focusScopeTree.getTreeNode(scope))) {
    if (s && isElementInScope(element, s.current)) return true;
  }
  return false;
}

/** @private Whether an element is inside the active focus scope or one of its children. */
export function isElementInChildOfActiveScope(element: Element): boolean {
  return isElementInChildScope(element, activeScope);
}

function isAncestorScope(ancestor: ScopeRef, scope: ScopeRef) {
  let parent = focusScopeTree.getTreeNode(scope)?.parent;
  while (parent) {
    if (parent.scopeRef === ancestor) return true;
    parent = parent.parent;
  }
  return false;
}

function focusElement(element: FocusableElement | null | undefined, scroll = false) {
  if (element == null) return;
  if (!scroll) {
    focusSafely(element);
  } else {
    try {
      element.focus();
    } catch {
      // ignore
    }
  }
}

function getFirstInScope(scope: Element[], tabbable = true): FocusableElement | null {
  if (!scope.length) return null;
  const sentinel = startSentinel(scope);
  let walker = getFocusableTreeWalker(getScopeRoot(scope), { tabbable }, scope);
  walker.currentNode = sentinel;
  let nextNode = walker.nextNode();
  // If the scope does not contain a tabbable element, use the first focusable element.
  if (tabbable && !nextNode) {
    walker = getFocusableTreeWalker(getScopeRoot(scope), { tabbable: false }, scope);
    walker.currentNode = sentinel;
    nextNode = walker.nextNode();
  }
  return nextNode as FocusableElement | null;
}

function focusFirstInScope(scope: Element[], tabbable = true) {
  focusElement(getFirstInScope(scope, tabbable));
}

function useAutoFocus(scopeRef: RefObject<Element[] | null>, autoFocus?: boolean) {
  const autoFocusRef = useRef(autoFocus);
  useEffect(() => {
    if (autoFocusRef.current) {
      activeScope = scopeRef;
      const ownerDocument = getOwnerDocument(scopeRef.current?.[0]);
      if (
        !isElementInScope(getActiveElement(ownerDocument), activeScope.current) &&
        scopeRef.current
      ) {
        focusFirstInScope(scopeRef.current);
      }
    }
    autoFocusRef.current = false;
  }, [scopeRef]);
}

function useActiveScopeTracker(
  scopeRef: RefObject<Element[] | null>,
  restore?: boolean,
  contain?: boolean,
) {
  // Tracks the active scope when neither restore nor contain is set; otherwise it is tracked by
  // useRestoreFocus or useFocusContainment.
  useLayoutEffect(() => {
    if (restore || contain) return;
    const scope = scopeRef.current;
    const ownerDocument = getOwnerDocument(scope?.[0]);
    const onFocus = (event: FocusEvent) => {
      const target = event.target as Element;
      if (isElementInScope(target, scopeRef.current)) {
        activeScope = scopeRef;
      } else if (!isElementInAnyScope(target)) {
        activeScope = null;
      }
    };
    ownerDocument.addEventListener('focusin', onFocus, false);
    scope?.forEach((element) => element.addEventListener('focusin', onFocus as EventListener));
    return () => {
      ownerDocument.removeEventListener('focusin', onFocus, false);
      scope?.forEach((element) => element.removeEventListener('focusin', onFocus as EventListener));
    };
  }, [scopeRef, restore, contain]);
}

function shouldRestoreFocus(scopeRef: ScopeRef) {
  let scope = focusScopeTree.getTreeNode(activeScope);
  while (scope && scope.scopeRef !== scopeRef) {
    if (scope.nodeToRestore) return false;
    scope = scope.parent;
  }
  return scope?.scopeRef === scopeRef;
}

function useRestoreFocus(
  scopeRef: RefObject<Element[] | null>,
  restoreFocusProp: FocusScopeRestoreFocus | undefined,
  contain?: boolean,
) {
  const restoreFocus = !!restoreFocusProp;
  const getRestoreFocusProp = useEffectEvent(() => restoreFocusProp);
  // Save the active element during render so it is captured before a child with autoFocus mounts.
  const nodeToRestoreRef = useRef(
    typeof document !== 'undefined'
      ? (getActiveElement(getOwnerDocument(scopeRef.current?.[0])) as FocusableElement | null)
      : null,
  );

  useEffect(() => {
    if (restoreFocus) setupModalityListeners();
  }, [restoreFocus]);

  // Restoring scopes track whether they are active, regardless of contain.
  useLayoutEffect(() => {
    const scope = scopeRef.current;
    const ownerDocument = getOwnerDocument(scope?.[0]);
    if (!restoreFocus || contain) return;
    const onFocus = () => {
      if (
        (!activeScope || isAncestorScope(activeScope, scopeRef)) &&
        isElementInScope(getActiveElement(ownerDocument), scopeRef.current)
      ) {
        activeScope = scopeRef;
      }
    };
    ownerDocument.addEventListener('focusin', onFocus, false);
    scope?.forEach((element) => element.addEventListener('focusin', onFocus));
    return () => {
      ownerDocument.removeEventListener('focusin', onFocus, false);
      scope?.forEach((element) => element.removeEventListener('focusin', onFocus));
    };
  }, [scopeRef, contain]);

  useLayoutEffect(() => {
    const ownerDocument = getOwnerDocument(scopeRef.current?.[0]);
    if (!restoreFocus) return;

    // Tabbing out of a restoring scope goes to the element after the node that had focus when the
    // scope mounted. This matters for portaled overlays.
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== 'Tab' ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        !shouldContainFocus(scopeRef) ||
        event.isComposing
      ) {
        return;
      }

      const focusedElement = ownerDocument.activeElement as FocusableElement;
      if (!isElementInChildScope(focusedElement, scopeRef) || !shouldRestoreFocus(scopeRef)) {
        return;
      }
      const treeNode = focusScopeTree.getTreeNode(scopeRef);
      if (!treeNode) return;
      let nodeToRestore = treeNode.nodeToRestore;

      const walker = getFocusableTreeWalker(ownerDocument.body, { tabbable: true });
      walker.currentNode = focusedElement;
      let nextElement = (
        event.shiftKey ? walker.previousNode() : walker.nextNode()
      ) as FocusableElement | null;

      if (!nodeToRestore || !nodeToRestore.isConnected || nodeToRestore === ownerDocument.body) {
        nodeToRestore = undefined;
        treeNode.nodeToRestore = undefined;
      }

      // If there is no next element, or it is outside the scope, move focus to the element after
      // the node to restore instead.
      if ((!nextElement || !isElementInChildScope(nextElement, scopeRef)) && nodeToRestore) {
        walker.currentNode = nodeToRestore;
        // Skip over elements within the scope, in case the scope immediately follows the node.
        do {
          nextElement = (
            event.shiftKey ? walker.previousNode() : walker.nextNode()
          ) as FocusableElement | null;
        } while (isElementInChildScope(nextElement, scopeRef));

        event.preventDefault();
        event.stopPropagation();
        if (nextElement) {
          focusElement(nextElement, true);
        } else if (!isElementInAnyScope(nodeToRestore)) {
          // Leaving the top level focus scope: move focus to the body.
          focusedElement.blur();
        } else {
          focusElement(nodeToRestore, true);
        }
      }
    };

    if (!contain) ownerDocument.addEventListener('keydown', onKeyDown, true);
    return () => {
      if (!contain) ownerDocument.removeEventListener('keydown', onKeyDown, true);
    };
  }, [scopeRef, restoreFocus, contain]);

  useLayoutEffect(() => {
    const ownerDocument = getOwnerDocument(scopeRef.current?.[0]);
    if (!restoreFocus) return;
    const treeNode = focusScopeTree.getTreeNode(scopeRef);
    if (!treeNode) return;
    treeNode.nodeToRestore = nodeToRestoreRef.current ?? undefined;
    return () => {
      const currentNode = focusScopeTree.getTreeNode(scopeRef);
      if (!currentNode) return;
      const nodeToRestore = currentNode.nodeToRestore;
      const hasRestoreTarget = typeof getRestoreFocusProp() !== 'boolean';

      // If focus was already lost to the body and this was the active scope, attempt to restore.
      const activeElement = getActiveElement(ownerDocument);
      if (
        (nodeToRestore || hasRestoreTarget) &&
        ((activeElement && isElementInChildScope(activeElement, scopeRef)) ||
          (activeElement === ownerDocument.body && shouldRestoreFocus(scopeRef)))
      ) {
        // Freeze the tree so it persists after the frame; nodes are removed during unmount.
        const clonedTree = focusScopeTree.clone();
        requestFrame(() => {
          // Only restore if focus was lost to the body; otherwise it was moved on purpose.
          if (ownerDocument.activeElement === ownerDocument.body || !ownerDocument.activeElement) {
            const defaultTarget = getDefaultRestoreTarget(clonedTree, scopeRef);
            const target = resolveRestoreFocus(getRestoreFocusProp(), defaultTarget);
            if (target === false) return;
            // Fall back to the default target if the chosen element is no longer in the DOM.
            const restoreTarget = target !== true && target.isConnected ? target : defaultTarget;
            if (restoreTarget) restoreFocusToElement(restoreTarget);
          }
        });
      }
    };
  }, [scopeRef, restoreFocus]);
}

/** The element a scope returns focus to by default when it unmounts, or null. */
function getDefaultRestoreTarget(tree: Tree, scopeRef: ScopeRef): FocusableElement | null {
  let treeNode = tree.getTreeNode(scopeRef);
  while (treeNode) {
    const nodeToRestore = treeNode.nodeToRestore;
    if (nodeToRestore?.isConnected) {
      // The body means nothing was focused when the scope mounted.
      return nodeToRestore === getOwnerDocument(nodeToRestore).body ? null : nodeToRestore;
    }
    treeNode = treeNode.parent;
  }

  // Otherwise use the first element in the nearest ancestor scope still in the tree.
  treeNode = tree.getTreeNode(scopeRef);
  while (treeNode) {
    if (treeNode.scopeRef?.current && focusScopeTree.getTreeNode(treeNode.scopeRef)) {
      const node = getFirstInScope(treeNode.scopeRef.current, true);
      if (node) return node;
    }
    treeNode = treeNode.parent;
  }
  return null;
}

function resolveRestoreFocus(
  restoreFocus: FocusScopeRestoreFocus | undefined,
  defaultTarget: FocusableElement | null,
): FocusableElement | boolean {
  if (typeof restoreFocus === 'function') {
    return restoreFocus({ modality: getInteractionModality(), defaultTarget }) ?? true;
  }
  if (restoreFocus && typeof restoreFocus === 'object') return restoreFocus.current ?? true;
  return !!restoreFocus;
}

function restoreFocusToElement(node: FocusableElement) {
  // Dispatch a custom event that parents can intercept to customize focus restoration.
  if (
    node.dispatchEvent(new CustomEvent(RESTORE_FOCUS_EVENT, { bubbles: true, cancelable: true }))
  ) {
    focusElement(node);
  }
}

/** Creates a FocusManager that moves focus within an element. */
export function createFocusManager(
  ref: RefObject<Element | null>,
  defaultOptions: FocusManagerOptions = {},
): FocusManager {
  return {
    focusNext(opts = {}) {
      const root = ref.current;
      if (!root) return null;
      const {
        from,
        tabbable = defaultOptions.tabbable,
        wrap = defaultOptions.wrap,
        accept = defaultOptions.accept,
      } = opts;
      const node = from || getActiveElement(getOwnerDocument(root));
      const walker = getFocusableTreeWalker(root, { tabbable, accept });
      if (node && root.contains(node)) walker.currentNode = node;
      let nextNode = walker.nextNode() as FocusableElement | null;
      if (!nextNode && wrap) {
        walker.currentNode = root;
        nextNode = walker.nextNode() as FocusableElement | null;
      }
      if (nextNode) focusElement(nextNode, true);
      return nextNode;
    },
    focusPrevious(opts = defaultOptions) {
      const root = ref.current;
      if (!root) return null;
      const {
        from,
        tabbable = defaultOptions.tabbable,
        wrap = defaultOptions.wrap,
        accept = defaultOptions.accept,
      } = opts;
      const node = from || getActiveElement(getOwnerDocument(root));
      const walker = getFocusableTreeWalker(root, { tabbable, accept });
      if (node && root.contains(node)) {
        walker.currentNode = node;
      } else {
        const next = lastNode(walker);
        if (next) focusElement(next, true);
        return next ?? null;
      }
      let previousNode = walker.previousNode() as FocusableElement | null;
      if (!previousNode && wrap) {
        walker.currentNode = root;
        const last = lastNode(walker);
        if (!last) return null;
        previousNode = last;
      }
      if (previousNode) focusElement(previousNode, true);
      return previousNode ?? null;
    },
    focusFirst(opts = defaultOptions) {
      const root = ref.current;
      if (!root) return null;
      const { tabbable = defaultOptions.tabbable, accept = defaultOptions.accept } = opts;
      const walker = getFocusableTreeWalker(root, { tabbable, accept });
      const nextNode = walker.nextNode() as FocusableElement | null;
      if (nextNode) focusElement(nextNode, true);
      return nextNode;
    },
    focusLast(opts = defaultOptions) {
      const root = ref.current;
      if (!root) return null;
      const { tabbable = defaultOptions.tabbable, accept = defaultOptions.accept } = opts;
      const walker = getFocusableTreeWalker(root, { tabbable, accept });
      const next = lastNode(walker);
      if (next) focusElement(next, true);
      return next ?? null;
    },
  };
}

class Tree {
  root: TreeNode;
  private fastMap = new Map<ScopeRef, TreeNode>();

  constructor() {
    this.root = new TreeNode({ scopeRef: null });
    this.fastMap.set(null, this.root);
  }

  get size(): number {
    return this.fastMap.size;
  }

  getTreeNode(data: ScopeRef): TreeNode | undefined {
    return this.fastMap.get(data);
  }

  addTreeNode(scopeRef: ScopeRef, parent: ScopeRef, nodeToRestore?: FocusableElement): void {
    const parentNode = this.fastMap.get(parent ?? null);
    if (!parentNode) return;
    const node = new TreeNode({ scopeRef });
    parentNode.addChild(node);
    node.parent = parentNode;
    this.fastMap.set(scopeRef, node);
    if (nodeToRestore) node.nodeToRestore = nodeToRestore;
  }

  addNode(node: TreeNode): void {
    this.fastMap.set(node.scopeRef, node);
  }

  removeTreeNode(scopeRef: ScopeRef): void {
    if (scopeRef === null) return;
    const node = this.fastMap.get(scopeRef);
    if (!node) return;
    const parentNode = node.parent;
    // If a sibling scope restores focus to something inside the removed scope, hand it this
    // scope's restore target instead.
    for (const current of this.traverse()) {
      if (
        current !== node &&
        node.nodeToRestore &&
        current.nodeToRestore &&
        node.scopeRef?.current &&
        isElementInScope(current.nodeToRestore, node.scopeRef.current)
      ) {
        current.nodeToRestore = node.nodeToRestore;
      }
    }
    const children = node.children;
    if (parentNode) {
      parentNode.removeChild(node);
      if (children.size > 0) children.forEach((child) => parentNode.addChild(child));
    }
    this.fastMap.delete(node.scopeRef);
  }

  // Pre-order depth first.
  *traverse(node: TreeNode = this.root): Generator<TreeNode> {
    if (node.scopeRef != null) yield node;
    if (node.children.size > 0) {
      for (const child of node.children) yield* this.traverse(child);
    }
  }

  clone(): Tree {
    const newTree = new Tree();
    for (const node of this.traverse()) {
      newTree.addTreeNode(node.scopeRef, node.parent?.scopeRef ?? null, node.nodeToRestore);
    }
    return newTree;
  }
}

class TreeNode {
  public scopeRef: ScopeRef;
  public nodeToRestore?: FocusableElement;
  public parent?: TreeNode;
  public children: Set<TreeNode> = new Set();
  public contain = false;

  constructor(props: { scopeRef: ScopeRef }) {
    this.scopeRef = props.scopeRef;
  }

  addChild(node: TreeNode): void {
    this.children.add(node);
    node.parent = this;
  }

  removeChild(node: TreeNode): void {
    this.children.delete(node);
    node.parent = undefined;
  }
}

/** @private */
export const focusScopeTree: Tree = /* @__PURE__ */ new Tree();
