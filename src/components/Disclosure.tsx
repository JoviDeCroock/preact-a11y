import { createContext } from 'preact';
import type { ComponentChildren, Ref } from 'preact';
import type { JSX } from '../preactTypes';
import {
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'preact/hooks';
import {
  syncDisclosurePanel,
  useDisclosure,
  type AriaDisclosureProps,
} from '../disclosure/useDisclosure';
import { useFocusRing } from '../interactions/useFocus';
import { mergeProps } from '../utils/mergeProps';
import { mergeRefs } from '../utils/mergeRefs';

export interface DisclosureGroupState {
  readonly allowsMultipleExpanded: boolean;
  readonly isDisabled: boolean;
  readonly expandedKeys: Set<string>;
  toggleKey(key: string): void;
  setExpandedKeys(keys: Set<string>): void;
}

const DisclosureGroupStateContext = /* @__PURE__ */ createContext<DisclosureGroupState | null>(
  null,
);

export interface DisclosureGroupProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, 'onChange'> {
  children: ComponentChildren;
  /** Whether more than one disclosure can be expanded at a time. @default false */
  allowsMultipleExpanded?: boolean;
  isDisabled?: boolean;
  expandedKeys?: Iterable<string>;
  defaultExpandedKeys?: Iterable<string>;
  onExpandedChange?: (keys: Set<string>) => void;
  elementRef?: Ref<HTMLDivElement>;
}

/** Groups disclosures so that, by default, only one of them is expanded at a time. */
export function DisclosureGroup({
  children,
  allowsMultipleExpanded = false,
  isDisabled = false,
  expandedKeys: controlledKeys,
  defaultExpandedKeys,
  onExpandedChange,
  elementRef,
  ...domProps
}: DisclosureGroupProps) {
  const [uncontrolled, setUncontrolled] = useState(() => new Set(defaultExpandedKeys));
  const expandedKeys = useMemo(
    () => (controlledKeys === undefined ? uncontrolled : new Set(controlledKeys)),
    [controlledKeys, uncontrolled],
  );

  function setExpandedKeys(keys: Set<string>) {
    if (controlledKeys === undefined) setUncontrolled(keys);
    onExpandedChange?.(keys);
  }

  useEffect(() => {
    if (!allowsMultipleExpanded && expandedKeys.size > 1)
      setExpandedKeys(new Set([expandedKeys.values().next().value!]));
  });

  const state: DisclosureGroupState = {
    allowsMultipleExpanded,
    isDisabled,
    expandedKeys,
    setExpandedKeys,
    toggleKey(key) {
      let keys: Set<string>;
      if (allowsMultipleExpanded) {
        keys = new Set(expandedKeys);
        if (keys.has(key)) keys.delete(key);
        else keys.add(key);
      } else keys = new Set(expandedKeys.has(key) ? [] : [key]);
      setExpandedKeys(keys);
    },
  };

  return (
    <div {...domProps} data-disabled={isDisabled || undefined} ref={elementRef}>
      <DisclosureGroupStateContext.Provider value={state}>
        {children}
      </DisclosureGroupStateContext.Provider>
    </div>
  );
}

interface InternalDisclosureContextValue {
  buttonProps: JSX.ButtonHTMLAttributes<HTMLButtonElement>;
  panelProps: JSX.HTMLAttributes<HTMLDivElement>;
  panelRef: { current: HTMLDivElement | null };
  isExpanded: boolean;
  isDisabled: boolean;
}

const InternalDisclosureContext =
  /* @__PURE__ */ createContext<InternalDisclosureContextValue | null>(null);

export interface DisclosureProps
  extends
    AriaDisclosureProps,
    Omit<JSX.HTMLAttributes<HTMLDivElement>, keyof AriaDisclosureProps | 'title' | 'id'> {
  children: ComponentChildren;
  /**
   * Renders a built-in trigger button with this content and wraps `children` in the panel.
   * Omit it to compose `DisclosureTrigger` and `DisclosurePanel` yourself.
   */
  title?: ComponentChildren;
  /** Identifies the disclosure within a `DisclosureGroup`. */
  id?: string;
  elementRef?: Ref<HTMLDivElement>;
  triggerClassName?: string;
  panelClassName?: string;
}

export function Disclosure({
  children,
  title,
  id: idProp,
  elementRef,
  triggerClassName,
  panelClassName,
  isExpanded: isExpandedProp,
  defaultExpanded,
  isDisabled: isDisabledProp,
  onExpandedChange,
  ...domProps
}: DisclosureProps) {
  const group = useContext(DisclosureGroupStateContext);
  const generatedId = useId();
  const id = idProp ?? generatedId;
  const panelRef = useRef<HTMLDivElement>(null);
  const isDisabled = Boolean(isDisabledProp || group?.isDisabled);
  const result = useDisclosure(
    {
      isExpanded: group ? group.expandedKeys.has(id) : isExpandedProp,
      defaultExpanded,
      isDisabled,
      onExpandedChange(next) {
        group?.toggleKey(id);
        onExpandedChange?.(next);
      },
    },
    panelRef,
  );
  const { focusProps, isFocusVisible } = useFocusRing({ within: true });
  const context: InternalDisclosureContextValue = {
    buttonProps: result.buttonProps,
    panelProps: result.panelProps,
    panelRef,
    isExpanded: result.isExpanded,
    isDisabled,
  };

  return (
    <InternalDisclosureContext.Provider value={context}>
      <div
        {...(mergeProps(
          domProps as Record<string, unknown>,
          focusProps as Record<string, unknown>,
        ) as JSX.HTMLAttributes<HTMLDivElement>)}
        data-disabled={isDisabled || undefined}
        data-expanded={result.isExpanded || undefined}
        data-focus-visible-within={isFocusVisible || undefined}
        ref={elementRef}
      >
        {title === undefined ? (
          children
        ) : (
          <>
            <DisclosureTrigger className={triggerClassName}>{title}</DisclosureTrigger>
            <DisclosurePanel className={panelClassName} role="region">
              {children}
            </DisclosurePanel>
          </>
        )}
      </div>
    </InternalDisclosureContext.Provider>
  );
}

function useInternalDisclosure(component: string) {
  const context = useContext(InternalDisclosureContext);
  if (!context) throw new Error(`${component} must be rendered inside <Disclosure>.`);
  return context;
}

export interface DisclosureTriggerProps extends Omit<
  JSX.ButtonHTMLAttributes<HTMLButtonElement>,
  'disabled'
> {
  children: ComponentChildren;
  elementRef?: Ref<HTMLButtonElement>;
}

/** The button that toggles its parent `Disclosure`. Wrap it in a heading for document outline. */
export function DisclosureTrigger({ children, elementRef, ...domProps }: DisclosureTriggerProps) {
  const context = useInternalDisclosure('DisclosureTrigger');
  const { focusProps, isFocused, isFocusVisible } = useFocusRing();
  return (
    <button
      {...(mergeProps(
        domProps as Record<string, unknown>,
        context.buttonProps as Record<string, unknown>,
        focusProps as Record<string, unknown>,
      ) as JSX.ButtonHTMLAttributes<HTMLButtonElement>)}
      data-disabled={context.isDisabled || undefined}
      data-expanded={context.isExpanded || undefined}
      data-focus-visible={isFocusVisible || undefined}
      data-focused={isFocused || undefined}
      ref={elementRef}
    >
      {children}
    </button>
  );
}

export interface DisclosurePanelProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, 'role'> {
  children: ComponentChildren;
  /** `region` makes a labelled landmark; use it sparingly. @default 'group' */
  role?: 'group' | 'region';
  elementRef?: Ref<HTMLDivElement>;
}

/**
 * The collapsible content of a `Disclosure`. While collapsed it uses `hidden="until-found"`, so
 * browser find-in-page can reveal (and expand) it.
 */
export function DisclosurePanel({
  children,
  role = 'group',
  elementRef,
  ...domProps
}: DisclosurePanelProps) {
  const context = useInternalDisclosure('DisclosurePanel');
  const { focusProps, isFocusVisible } = useFocusRing({ within: true });
  useLayoutEffect(() => {
    if (context.panelRef.current) syncDisclosurePanel(context.panelRef.current, context.isExpanded);
  });
  return (
    <div
      {...(mergeProps(
        domProps as Record<string, unknown>,
        context.panelProps as Record<string, unknown>,
        focusProps as Record<string, unknown>,
      ) as JSX.HTMLAttributes<HTMLDivElement>)}
      data-focus-visible-within={isFocusVisible || undefined}
      ref={mergeRefs(context.panelRef, elementRef)}
      role={role}
    >
      {children}
    </div>
  );
}
