import { createContext } from 'preact';
import type { ComponentChildren, Ref } from 'preact';
import type { JSX } from '../preactTypes';
import { useContext, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  tabKeyToId,
  useTab,
  useTabList,
  useTabPanel,
  type AriaTabListProps,
  type KeyboardActivation,
  type TabOrientation,
} from '../tabs/useTabs';
import { useFocusRing } from '../interactions/useFocus';
import { mergeProps } from '../utils/mergeProps';
import { mergeRefs } from '../utils/mergeRefs';

interface TabsContextValue {
  baseId: string;
  selectedKey: string | undefined;
  focusedKey: string | undefined;
  orientation: TabOrientation;
  keyboardActivation: KeyboardActivation;
  shouldFocusWrap: boolean;
  isDisabled: boolean;
  disabledKeys: ReadonlySet<string>;
  select(key: string): void;
  setFocusedKey(key: string): void;
}

const TabsContext = /* @__PURE__ */ createContext<TabsContextValue | null>(null);

function useTabsContext(component: string): TabsContextValue {
  const context = useContext(TabsContext);
  if (!context) throw new Error(`${component} must be rendered inside <Tabs>.`);
  return context;
}

export interface TabsProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, 'onChange'> {
  children: ComponentChildren;
  selectedKey?: string;
  defaultSelectedKey?: string;
  orientation?: TabOrientation;
  keyboardActivation?: KeyboardActivation;
  /** Whether arrow-key focus wraps between the first and last tabs. @default true */
  shouldFocusWrap?: boolean;
  /** Disables every tab. */
  isDisabled?: boolean;
  /** Keys of tabs that cannot be selected or focused with the keyboard. */
  disabledKeys?: Iterable<string>;
  elementRef?: Ref<HTMLDivElement>;
  onSelectionChange?: (key: string) => void;
}

export function Tabs({
  children,
  selectedKey,
  defaultSelectedKey,
  orientation = 'horizontal',
  keyboardActivation = 'automatic',
  shouldFocusWrap = true,
  isDisabled = false,
  disabledKeys,
  elementRef,
  onSelectionChange,
  ...domProps
}: TabsProps) {
  const [uncontrolled, setUncontrolled] = useState(defaultSelectedKey);
  const [focusedKey, setFocusedKey] = useState<string>();
  const selection = selectedKey ?? uncontrolled;
  const baseId = `preact-a11y-tabs-${useId()}`;
  const rootRef = useRef<HTMLDivElement>(null);
  const disabled = new Set(disabledKeys);

  // Ensure a tab is always selected: when nothing (or a tab that no longer exists) is selected,
  // fall back to the first enabled tab, or the first tab when every tab is disabled.
  useLayoutEffect(() => {
    if (selectedKey != null || !rootRef.current) return;
    const tabs = Array.from(
      rootRef.current.querySelectorAll<HTMLElement>(`[role="tab"][data-tabs="${baseId}"]`),
    );
    if (!tabs.length || tabs.some((tab) => tab.dataset.key === uncontrolled)) return;
    const fallback = tabs.find((tab) => tab.getAttribute('aria-disabled') !== 'true') ?? tabs[0]!;
    setUncontrolled(fallback.dataset.key);
  });

  // When the selection changes while focus is outside the tab list, the selected tab becomes the
  // keyboard entry point again.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const active = root?.ownerDocument.activeElement;
    if (!active || !root?.contains(active) || active.getAttribute('role') !== 'tab')
      setFocusedKey(undefined);
  }, [selection]);

  const context: TabsContextValue = {
    baseId,
    selectedKey: selection,
    focusedKey,
    orientation,
    keyboardActivation,
    shouldFocusWrap,
    isDisabled,
    disabledKeys: disabled,
    select(key) {
      setFocusedKey(key);
      if (key === selection) return;
      if (selectedKey === undefined) setUncontrolled(key);
      onSelectionChange?.(key);
    },
    setFocusedKey,
  };

  return (
    <TabsContext.Provider value={context}>
      <div
        {...domProps}
        data-disabled={isDisabled || undefined}
        data-orientation={orientation}
        ref={mergeRefs(rootRef, elementRef)}
      >
        {children}
      </div>
    </TabsContext.Provider>
  );
}

export interface TabListProps
  extends
    Omit<AriaTabListProps, 'orientation' | 'keyboardActivation' | 'shouldFocusWrap' | 'isDisabled'>,
    Omit<JSX.HTMLAttributes<HTMLDivElement>, keyof AriaTabListProps> {
  children: ComponentChildren;
  elementRef?: Ref<HTMLDivElement>;
}

export function TabList({
  children,
  elementRef,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  'aria-describedby': ariaDescribedby,
  ...domProps
}: TabListProps) {
  const context = useTabsContext('TabList');
  const { tabListProps } = useTabList({
    orientation: context.orientation,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledby,
    'aria-describedby': ariaDescribedby,
  });
  return (
    <div
      {...mergeProps<Record<string, unknown>>(
        domProps as Record<string, unknown>,
        tabListProps as Record<string, unknown>,
      )}
      data-disabled={context.isDisabled || undefined}
      data-orientation={context.orientation}
      ref={elementRef}
    >
      {children}
    </div>
  );
}

export interface TabProps extends Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, 'id'> {
  id: string;
  children: ComponentChildren;
  isDisabled?: boolean;
  elementRef?: Ref<HTMLButtonElement>;
}

export function Tab({
  id,
  children,
  isDisabled: isDisabledProp,
  elementRef,
  ...domProps
}: TabProps) {
  const context = useTabsContext('Tab');
  const tabId = `${context.baseId}-tab-${tabKeyToId(id)}`;
  const panelId = `${context.baseId}-panel-${tabKeyToId(id)}`;
  const isSelected = context.selectedKey === id;
  const isDisabled = Boolean(isDisabledProp || context.isDisabled || context.disabledKeys.has(id));
  const { tabProps } = useTab({
    id: tabId,
    itemKey: id,
    panelId,
    isSelected,
    isDisabled,
    isFocusTarget:
      context.keyboardActivation === 'manual' && context.focusedKey != null
        ? context.focusedKey === id
        : isSelected,
    orientation: context.orientation,
    keyboardActivation: context.keyboardActivation,
    shouldFocusWrap: context.shouldFocusWrap,
    'aria-label': domProps['aria-label'] as string | undefined,
    'aria-labelledby': domProps['aria-labelledby'] as string | undefined,
    onSelect: context.select,
    onFocusChange: context.setFocusedKey,
  });
  const { focusProps, isFocused, isFocusVisible } = useFocusRing();

  return (
    <button
      {...(mergeProps(
        domProps as Record<string, unknown>,
        tabProps as Record<string, unknown>,
        focusProps as Record<string, unknown>,
      ) as JSX.ButtonHTMLAttributes<HTMLButtonElement>)}
      data-disabled={isDisabled || undefined}
      data-focus-visible={isFocusVisible || undefined}
      data-focused={isFocused || undefined}
      data-key={id}
      data-selected={isSelected || undefined}
      data-tabs={context.baseId}
      ref={elementRef}
    >
      {children}
    </button>
  );
}

export interface TabPanelProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, 'id'> {
  id: string;
  children: ComponentChildren;
  /**
   * Keeps the panel mounted (hidden and inert) while its tab is not selected, so its state is
   * preserved. By default inactive panels are not rendered.
   */
  shouldForceMount?: boolean;
  elementRef?: Ref<HTMLDivElement>;
}

export function TabPanel({
  id,
  children,
  shouldForceMount = false,
  elementRef,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  'aria-describedby': ariaDescribedby,
  ...domProps
}: TabPanelProps) {
  const context = useTabsContext('TabPanel');
  const ref = useRef<HTMLDivElement>(null);
  const isSelected = context.selectedKey === id;
  const { tabPanelProps } = useTabPanel(
    {
      id: `${context.baseId}-panel-${tabKeyToId(id)}`,
      tabId: `${context.baseId}-tab-${tabKeyToId(id)}`,
      isSelected,
      'aria-label': ariaLabel as string | undefined,
      'aria-labelledby': ariaLabelledby as string | undefined,
      'aria-describedby': ariaDescribedby as string | undefined,
    },
    ref,
  );
  const { focusProps, isFocused, isFocusVisible } = useFocusRing();
  if (!isSelected && !shouldForceMount) return null;
  return (
    <div
      {...(mergeProps(
        domProps as Record<string, unknown>,
        tabPanelProps as Record<string, unknown>,
        focusProps as Record<string, unknown>,
      ) as JSX.HTMLAttributes<HTMLDivElement>)}
      data-focus-visible={isFocusVisible || undefined}
      data-focused={isFocused || undefined}
      data-inert={isSelected ? undefined : 'true'}
      inert={!isSelected || undefined}
      ref={mergeRefs(ref, elementRef)}
    >
      {children}
    </div>
  );
}
