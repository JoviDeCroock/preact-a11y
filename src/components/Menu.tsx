import { createContext, h, toChildArray } from 'preact';
import type { ComponentChildren, Ref, VNode } from 'preact';
import type {
  JSX,
  RefObject,
  TargetedKeyboardEvent,
  TargetedMouseEvent,
  TargetedPointerEvent,
} from '../preactTypes';
import { useContext, useEffect, useId, useRef, useState } from 'preact/hooks';
import { useInteractOutside } from '../interactions/useInteractOutside';
import {
  useMenu,
  useMenuItem,
  type MenuActionInteraction,
  type MenuSelectionMode,
} from '../menu/useMenu';
import { useMenuSection } from '../menu/useMenuSection';
import {
  useMenuTrigger,
  type MenuFocusStrategy,
  type MenuTriggerType,
} from '../menu/useMenuTrigger';
import { useSubmenuTrigger, type SubmenuFocusStrategy } from '../menu/useSubmenuTrigger';
import {
  shouldClientNavigate,
  useRouterContext,
  type RouterOptions,
} from '../navigation/RouterProvider';
import { mergeRefs } from '../utils/mergeRefs';
import { mergeProps } from '../utils/mergeProps';

interface ItemActionOptions {
  onAction?: () => void;
  shouldCloseOnSelect?: boolean;
  isLink?: boolean;
}

interface MenuContextValue {
  baseId: string;
  focusedKey: string | undefined;
  selectedKeys: Set<string>;
  disabledKeys: Set<string>;
  selectionMode: MenuSelectionMode;
  isDisabled: boolean;
  level: number;
  menuRef: RefObject<HTMLDivElement>;
  itemId(key: string): string;
  close(): void;
  focus(key: string): void;
  action(key: string, interaction: MenuActionInteraction, options: ItemActionOptions): void;
}

const MenuContext = /* @__PURE__ */ createContext<MenuContextValue | null>(null);
const SectionContext = /* @__PURE__ */ createContext<{ shouldCloseOnSelect?: boolean } | null>(
  null,
);

interface SubmenuMenuContextValue {
  id: string;
  'aria-labelledby': string;
  autoFocus?: SubmenuFocusStrategy;
  submenuLevel: number;
  menuRef: RefObject<HTMLDivElement>;
  onKeyDown(event: TargetedKeyboardEvent<HTMLElement>): void;
  onClose?: () => void;
}

interface SubmenuItemContextValue {
  isOpen: boolean;
  triggerProps: JSX.HTMLAttributes<HTMLElement>;
  ref: RefObject<HTMLElement>;
}

const SubmenuMenuContext = /* @__PURE__ */ createContext<SubmenuMenuContextValue | null>(null);
const SubmenuItemContext = /* @__PURE__ */ createContext<SubmenuItemContextValue | null>(null);

export interface MenuProps extends Omit<
  JSX.HTMLAttributes<HTMLDivElement>,
  'aria-label' | 'aria-labelledby' | 'autoFocus' | 'id' | 'onSelect'
> {
  children: ComponentChildren;
  /**
   * Whether to focus the menu on mount; `'first'`/`'last'` also move virtual focus to that item
   * (or the first selected item). `true` focuses the menu without an active item.
   * @default 'first'
   */
  autoFocus?: boolean | 'first' | 'last';
  /** The type of selection allowed in the menu. @default 'none' */
  selectionMode?: MenuSelectionMode;
  selectedKeys?: Iterable<string>;
  defaultSelectedKeys?: Iterable<string>;
  disabledKeys?: Iterable<string>;
  isDisabled?: boolean;
  /** Whether the menu closes when an item is selected. Defaults to React Aria's heuristic. */
  shouldCloseOnSelect?: boolean;
  /** @deprecated Use `shouldCloseOnSelect`. */
  closeOnSelect?: boolean;
  /** Whether keyboard navigation wraps around. @default true */
  shouldFocusWrap?: boolean;
  /** Rendered when the menu has no items. */
  renderEmptyState?: () => ComponentChildren;
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  elementRef?: Ref<HTMLDivElement>;
  onAction?: (key: string) => void;
  onSelectionChange?: (keys: Set<string>) => void;
  onClose?: () => void;
}

export function Menu(props: MenuProps) {
  const submenu = useContext(SubmenuMenuContext);
  const {
    children,
    autoFocus = submenu ? submenu.autoFocus : 'first',
    selectionMode = 'none',
    selectedKeys,
    defaultSelectedKeys,
    disabledKeys,
    isDisabled = false,
    shouldCloseOnSelect,
    closeOnSelect,
    shouldFocusWrap,
    renderEmptyState,
    elementRef,
    onAction,
    onSelectionChange,
    onClose = submenu?.onClose,
    onKeyDown,
    id,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledby = submenu?.['aria-labelledby'],
    ...domProps
  } = props;
  const localRef = useRef<HTMLDivElement>(null);
  const [focusedKey, setFocusedKey] = useState<string>();
  const [uncontrolled, setUncontrolled] = useState(() => new Set(defaultSelectedKeys));
  const generatedId = useId();
  const baseId = id ?? submenu?.id ?? `preact-a11y-menu-${generatedId}`;
  const selection = selectedKeys === undefined ? uncontrolled : new Set(selectedKeys);
  const disabled = new Set(disabledKeys);
  const itemPrefix = `${baseId}-item-`;
  const isEmpty = toChildArray(children).length === 0;

  function setSelection(next: Set<string>) {
    if (selectedKeys === undefined) setUncontrolled(next);
    onSelectionChange?.(next);
  }

  function action(key: string, interaction: MenuActionInteraction, options: ItemActionOptions) {
    if (isDisabled || disabled.has(key)) return;
    if (selectionMode !== 'none') {
      const next = new Set(selectionMode === 'single' ? [] : selection);
      if (selection.has(key)) next.delete(key);
      else next.add(key);
      setSelection(next);
    }
    options.onAction?.();
    onAction?.(key);
    const defaultClose =
      interaction.pointerType === 'keyboard'
        ? interaction.key === 'Enter' || selectionMode === 'none' || !!options.isLink
        : selectionMode !== 'multiple' || !!options.isLink;
    const close =
      options.shouldCloseOnSelect ?? shouldCloseOnSelect ?? closeOnSelect ?? defaultClose;
    if (close) onClose?.();
  }

  const context: MenuContextValue = {
    baseId,
    focusedKey,
    selectedKeys: selection,
    disabledKeys: disabled,
    selectionMode,
    isDisabled,
    level: submenu ? submenu.submenuLevel : 0,
    menuRef: localRef,
    itemId: (key) => `${itemPrefix}${key}`,
    close: () => onClose?.(),
    focus(key) {
      const menu = localRef.current;
      if (menu && menu.ownerDocument.activeElement !== menu) menu.focus({ preventScroll: true });
      setFocusedKey(key);
    },
    action,
  };
  const { menuProps } = useMenu(
    {
      focusedKey: focusedKey ? `${itemPrefix}${focusedKey}` : undefined,
      autoFocus,
      isDisabled,
      shouldFocusWrap,
      'aria-label': typeof ariaLabel === 'string' ? ariaLabel : undefined,
      'aria-labelledby': typeof ariaLabelledby === 'string' ? ariaLabelledby : undefined,
      onFocusedKeyChange(itemId) {
        setFocusedKey(itemId.replace(itemPrefix, ''));
      },
      onAction(itemId, interaction) {
        action(itemId.replace(itemPrefix, ''), interaction ?? { pointerType: 'keyboard' }, {});
      },
      onClose,
    },
    localRef,
  );
  useInteractOutside({
    ref: localRef,
    isDisabled: !!submenu || !onClose,
    onInteractOutside: onClose,
  });

  return (
    <MenuContext.Provider value={context}>
      <SubmenuMenuContext.Provider value={null}>
        <div
          {...mergeProps<Record<string, unknown>>(
            domProps as Record<string, unknown>,
            menuProps as Record<string, unknown>,
          )}
          data-empty={isEmpty || undefined}
          data-submenu-level={submenu ? submenu.submenuLevel : undefined}
          id={baseId}
          onKeyDown={(event: TargetedKeyboardEvent<HTMLDivElement>) => {
            submenu?.onKeyDown(event);
            if (!event.defaultPrevented) onKeyDown?.(event);
            menuProps.onKeyDown(event);
          }}
          ref={mergeRefs(localRef, submenu?.menuRef, elementRef)}
        >
          {isEmpty ? renderEmptyState?.() : children}
        </div>
      </SubmenuMenuContext.Provider>
    </MenuContext.Provider>
  );
}

export interface MenuItemProps extends Omit<
  JSX.HTMLAttributes<HTMLElement>,
  'id' | 'aria-label' | 'onAction'
> {
  id: string;
  children: ComponentChildren;
  /** Explicit role. When omitted the role follows the menu's `selectionMode`. */
  type?: 'item' | 'checkbox' | 'radio';
  isDisabled?: boolean;
  /** A string representation of the item contents, used for typeahead. */
  textValue?: string;
  'aria-label'?: string;
  /** Renders the item as a link. */
  href?: string;
  target?: string;
  rel?: string;
  download?: string | boolean;
  hrefLang?: string;
  routerOptions?: RouterOptions;
  /** Called when the item is activated, in addition to the menu's `onAction`. */
  onAction?: () => void;
  /** Whether the menu closes when this item is activated. */
  shouldCloseOnSelect?: boolean;
  elementRef?: Ref<HTMLElement>;
}

export function MenuItem({
  id,
  children,
  type,
  isDisabled: isItemDisabled,
  textValue,
  href,
  target,
  rel,
  download,
  hrefLang,
  routerOptions,
  onAction,
  shouldCloseOnSelect,
  elementRef,
  'aria-label': ariaLabel,
  onClick,
  onKeyDown,
  ...domProps
}: MenuItemProps): VNode {
  const context = useContext(MenuContext);
  if (!context) throw new Error('MenuItem must be rendered inside <Menu>.');
  const section = useContext(SectionContext);
  const submenu = useContext(SubmenuItemContext);
  const router = useRouterContext();
  const keyboardKey = useRef<string | undefined>(undefined);
  const [isHovered, setHovered] = useState(false);
  const isFocused = context.focusedKey === id;
  const isSelected = context.selectedKeys.has(id);
  const isDisabled =
    context.isDisabled || isItemDisabled || context.disabledKeys.has(id) || undefined;
  const itemId = context.itemId(id);
  const isLink = href != null;
  const triggerProps = submenu?.triggerProps;
  const actionOptions = {
    onAction,
    isLink,
    shouldCloseOnSelect: shouldCloseOnSelect ?? section?.shouldCloseOnSelect,
  };
  const { menuItemProps } = useMenuItem({
    id: itemId,
    key: id,
    type: submenu ? 'item' : type,
    selectionMode: submenu ? 'none' : context.selectionMode,
    isSelected,
    isDisabled,
    textValue,
    'aria-label': ariaLabel,
    'aria-haspopup': triggerProps?.['aria-haspopup'] as 'menu' | 'dialog' | undefined,
    'aria-expanded': submenu?.isOpen,
    'aria-controls': triggerProps?.['aria-controls'] as string | undefined,
    onAction(key, interaction) {
      const keyboard = keyboardKey.current;
      keyboardKey.current = undefined;
      context.action(
        key,
        keyboard
          ? { pointerType: 'keyboard', key: keyboard }
          : (interaction ?? { pointerType: 'mouse' }),
        actionOptions,
      );
    },
    onFocus(key) {
      if (submenu?.isOpen) return;
      context.focus(key);
    },
  });

  const resolvedHref = router.useHref(href ?? '');
  const linkProps = isLink
    ? { href: isDisabled ? undefined : resolvedHref, target, rel, download, hrefLang, tabIndex: -1 }
    : {};

  const elementProps: JSX.HTMLAttributes<HTMLElement> & Record<string, unknown> = {
    ...(domProps as JSX.HTMLAttributes<HTMLElement>),
    ...menuItemProps,
    ...linkProps,
    id: submenu ? (triggerProps?.id as string) : itemId,
    'data-key': itemId,
    'data-disabled': isDisabled || undefined,
    'data-focused': isFocused || undefined,
    'data-hovered': isHovered || undefined,
    'data-selected': isSelected || undefined,
    'data-selection-mode': context.selectionMode === 'none' ? undefined : context.selectionMode,
    'data-has-submenu': submenu ? true : undefined,
    'data-open': submenu?.isOpen || undefined,
    ref: mergeRefs(submenu?.ref, elementRef),
    onpointerenter(event: TargetedPointerEvent<HTMLElement>) {
      if (!isDisabled && event.pointerType !== 'touch') setHovered(true);
      triggerProps?.onpointerenter?.(event as never);
    },
    onpointerleave(event: TargetedPointerEvent<HTMLElement>) {
      setHovered(false);
      triggerProps?.onpointerleave?.(event as never);
    },
    onKeyDown(event: TargetedKeyboardEvent<HTMLElement>) {
      onKeyDown?.(event as never);
      if (event.defaultPrevented || isDisabled) return;
      if (submenu) {
        triggerProps?.onKeyDown?.(event as never);
        return;
      }
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      if (isLink && event.key === 'Enter') {
        // Follow the link natively (or through the router); the click performs the action.
        keyboardKey.current = event.key;
        event.currentTarget.click();
        return;
      }
      context.action(id, { pointerType: 'keyboard', key: event.key }, actionOptions);
    },
    onClick(event: TargetedMouseEvent<HTMLElement>) {
      onClick?.(event as never);
      if (submenu) {
        if (!isDisabled) triggerProps?.onClick?.(event as never);
        return;
      }
      menuItemProps.onClick(event);
      if (
        href != null &&
        !isDisabled &&
        !event.defaultPrevented &&
        !router.isNative &&
        router.navigate &&
        event.currentTarget instanceof HTMLAnchorElement &&
        shouldClientNavigate(event.currentTarget, event)
      ) {
        event.preventDefault();
        router.navigate(href, routerOptions);
      }
    },
  };

  return h(isLink ? 'a' : 'div', elementProps, children);
}

export interface MenuSectionProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, 'aria-label'> {
  children: ComponentChildren;
  /** A visible heading for the section. */
  heading?: ComponentChildren;
  'aria-label'?: string;
  /** Whether the menu closes when an item in this section is selected. */
  shouldCloseOnSelect?: boolean;
  headingClassName?: string;
}

export function MenuSection({
  children,
  heading,
  'aria-label': ariaLabel,
  shouldCloseOnSelect,
  headingClassName,
  ...domProps
}: MenuSectionProps) {
  const parentSection = useContext(SectionContext);
  const { headingProps, groupProps } = useMenuSection({ heading, 'aria-label': ariaLabel });
  return (
    <SectionContext.Provider
      value={{ shouldCloseOnSelect: shouldCloseOnSelect ?? parentSection?.shouldCloseOnSelect }}
    >
      <div {...domProps} {...groupProps}>
        {heading != null && heading !== '' && heading !== false && (
          <div {...headingProps} className={headingClassName}>
            {heading}
          </div>
        )}
        {children}
      </div>
    </SectionContext.Provider>
  );
}

export interface SubmenuTriggerProps {
  /** The trigger `MenuItem` followed by the submenu `Menu`. */
  children: ComponentChildren;
  /** Hover delay in milliseconds before the submenu opens. @default 200 */
  delay?: number;
}

/** Wraps a submenu's trigger item and the submenu itself. */
export function SubmenuTrigger({ children, delay = 200 }: SubmenuTriggerProps) {
  const parent = useContext(MenuContext);
  if (!parent) throw new Error('SubmenuTrigger must be rendered inside <Menu>.');
  const [triggerChild, submenuChild] = toChildArray(children) as VNode<{
    id: string;
    isDisabled?: boolean;
  }>[];
  const triggerKey = triggerChild?.props.id ?? '';
  const [isOpen, setOpen] = useState(false);
  const [focusStrategy, setFocusStrategy] = useState<SubmenuFocusStrategy>();
  const triggerRef = useRef<HTMLElement>(null);
  const submenuRef = useRef<HTMLDivElement>(null);
  const isDisabled =
    parent.isDisabled || !!triggerChild?.props.isDisabled || parent.disabledKeys.has(triggerKey);
  const submenuId = `${parent.itemId(triggerKey)}-submenu`;
  const { submenuTriggerProps, submenuProps } = useSubmenuTrigger(
    {
      parentMenuRef: parent.menuRef,
      submenuRef,
      delay,
      isDisabled,
      triggerId: parent.itemId(triggerKey),
      submenuId,
    },
    {
      isOpen,
      focusStrategy,
      open(strategy) {
        setFocusStrategy(strategy);
        setOpen(true);
        parent.focus(triggerKey);
      },
      close() {
        setOpen(false);
      },
    },
    triggerRef,
  );

  // Moving virtual focus to another item of the parent menu closes the submenu.
  useEffect(() => {
    if (isOpen && parent.focusedKey !== undefined && parent.focusedKey !== triggerKey) {
      setOpen(false);
    }
  }, [isOpen, parent.focusedKey, triggerKey]);

  return (
    <>
      <SubmenuItemContext.Provider
        value={{ isOpen, triggerProps: submenuTriggerProps, ref: triggerRef }}
      >
        {triggerChild}
      </SubmenuItemContext.Provider>
      {isOpen && (
        <SubmenuMenuContext.Provider
          value={{
            id: submenuId,
            'aria-labelledby': parent.itemId(triggerKey),
            autoFocus: submenuProps.autoFocus,
            submenuLevel: parent.level + 1,
            menuRef: submenuRef,
            onKeyDown: submenuProps.onKeyDown as SubmenuMenuContextValue['onKeyDown'],
            onClose: parent.close,
          }}
        >
          {submenuChild}
        </SubmenuMenuContext.Provider>
      )}
    </>
  );
}

export interface MenuTriggerProps {
  children: ComponentChildren;
  label: ComponentChildren;
  isDisabled?: boolean;
  isOpen?: boolean;
  defaultOpen?: boolean;
  /** How the menu opens. @default 'press' */
  trigger?: MenuTriggerType;
  className?: string;
  triggerClassName?: string;
  menuClassName?: string;
  'aria-label'?: string;
  selectionMode?: MenuSelectionMode;
  selectedKeys?: Iterable<string>;
  defaultSelectedKeys?: Iterable<string>;
  disabledKeys?: Iterable<string>;
  shouldCloseOnSelect?: boolean;
  shouldFocusWrap?: boolean;
  onAction?: (key: string) => void;
  onSelectionChange?: (keys: Set<string>) => void;
  onOpenChange?: (isOpen: boolean) => void;
}

export function MenuTrigger({
  children,
  label,
  isDisabled,
  isOpen,
  defaultOpen = false,
  trigger = 'press',
  className,
  triggerClassName,
  menuClassName,
  'aria-label': ariaLabel,
  selectionMode,
  selectedKeys,
  defaultSelectedKeys,
  disabledKeys,
  shouldCloseOnSelect,
  shouldFocusWrap,
  onAction,
  onSelectionChange,
  onOpenChange,
}: MenuTriggerProps) {
  const [uncontrolled, setUncontrolled] = useState(defaultOpen);
  const [focusStrategy, setFocusStrategy] = useState<MenuFocusStrategy | undefined>(
    defaultOpen ? 'first' : undefined,
  );
  const [uncontrolledSelection, setUncontrolledSelection] = useState(
    () => new Set(defaultSelectedKeys),
  );
  const open = isOpen ?? uncontrolled;
  const openRef = useRef(open);
  openRef.current = open;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const generatedId = useId();
  const triggerId = `preact-a11y-menu-trigger-${generatedId}`;
  const menuId = `preact-a11y-menu-${generatedId}`;

  function setOpen(next: boolean, strategy?: MenuFocusStrategy) {
    if (next) setFocusStrategy(strategy);
    if (next === openRef.current) return;
    openRef.current = next;
    if (isOpen === undefined) setUncontrolled(next);
    onOpenChange?.(next);
    if (!next) {
      const active = triggerRef.current?.ownerDocument.activeElement;
      const shouldRestore =
        !active || active === active.ownerDocument.body || !!containerRef.current?.contains(active);
      if (shouldRestore) queueMicrotask(() => triggerRef.current?.focus({ preventScroll: true }));
    }
  }

  const { menuTriggerProps, menuProps } = useMenuTrigger({
    isOpen: open,
    isDisabled,
    triggerId,
    menuId,
    trigger,
    focusStrategy,
    onOpenChange: setOpen,
  });

  return (
    <div className={className} ref={containerRef}>
      <button
        {...menuTriggerProps}
        aria-label={ariaLabel}
        className={triggerClassName}
        data-open={open || undefined}
        data-pressed={open || undefined}
        ref={triggerRef}
      >
        {label}
      </button>
      {open && (
        <Menu
          aria-labelledby={menuProps['aria-labelledby']}
          autoFocus={menuProps.autoFocus}
          className={menuClassName}
          disabledKeys={disabledKeys}
          id={menuProps.id}
          selectedKeys={selectedKeys ?? uncontrolledSelection}
          selectionMode={selectionMode}
          shouldCloseOnSelect={shouldCloseOnSelect}
          shouldFocusWrap={shouldFocusWrap}
          onAction={onAction}
          onClose={menuProps.onClose}
          onSelectionChange={(keys) => {
            if (selectedKeys === undefined) setUncontrolledSelection(keys);
            onSelectionChange?.(keys);
          }}
        >
          {children}
        </Menu>
      )}
    </div>
  );
}
