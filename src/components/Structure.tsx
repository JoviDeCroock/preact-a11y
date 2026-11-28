import { createContext, toChildArray } from 'preact';
import type { ComponentChildren, Ref } from 'preact';
import type { JSX } from '../preactTypes';
import { useContext, useRef } from 'preact/hooks';
import { useLink } from '../hooks/useLink';
import type { RouterOptions } from '../navigation/RouterProvider';
import { useDialog, type AriaDialogProps } from '../dialog/useDialog';
import {
  useBreadcrumbItem,
  useBreadcrumbs,
  type AriaBreadcrumbsProps,
  type BreadcrumbCurrent,
} from '../navigation/useBreadcrumbs';
import { useToolbar, type AriaToolbarProps } from '../navigation/useToolbar';
import { mergeRefs } from '../utils/mergeRefs';
import { mergeProps } from '../utils/mergeProps';

interface BreadcrumbContextValue {
  isCurrent: boolean;
  isDisabled: boolean;
  onAction?: (key: string) => void;
}

const BreadcrumbContext = /* @__PURE__ */ createContext<BreadcrumbContextValue | null>(null);

export interface BreadcrumbsProps
  extends AriaBreadcrumbsProps, Omit<JSX.HTMLAttributes<HTMLElement>, keyof AriaBreadcrumbsProps> {
  children: ComponentChildren;
  /** Disables every breadcrumb. */
  isDisabled?: boolean;
  /** Called with a breadcrumb's `id` when it is pressed. */
  onAction?: (key: string) => void;
  elementRef?: Ref<HTMLElement>;
  listClassName?: string;
}

export function Breadcrumbs({
  children,
  isDisabled = false,
  onAction,
  elementRef,
  listClassName,
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  'aria-describedby': ariaDescribedby,
  ...domProps
}: BreadcrumbsProps) {
  const { navProps } = useBreadcrumbs({
    id,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledby,
    'aria-describedby': ariaDescribedby,
  });
  const items = toChildArray(children);
  // The last breadcrumb is the current page unless an item sets `isCurrent` explicitly.
  const hasExplicitCurrent = items.some(
    (item) => typeof item === 'object' && (item.props as BreadcrumbProps).isCurrent != null,
  );
  return (
    <nav {...domProps} {...navProps} data-disabled={isDisabled || undefined} ref={elementRef}>
      <ol className={listClassName}>
        {items.map((item, index) => (
          <BreadcrumbContext.Provider
            key={typeof item === 'object' && item.key != null ? item.key : index}
            value={{
              isCurrent: !hasExplicitCurrent && index === items.length - 1,
              isDisabled,
              onAction,
            }}
          >
            {item}
          </BreadcrumbContext.Provider>
        ))}
      </ol>
    </nav>
  );
}

export interface BreadcrumbProps extends Omit<JSX.HTMLAttributes<HTMLLIElement>, 'id'> {
  children: ComponentChildren;
  /** Identifies the item for `Breadcrumbs` `onAction`. */
  id?: string;
  href?: string;
  target?: string;
  rel?: string;
  routerOptions?: RouterOptions;
  /** Overrides automatic current-item detection (the last item is current by default). */
  isCurrent?: boolean;
  'aria-current'?: BreadcrumbCurrent;
  isDisabled?: boolean;
  linkClassName?: string;
  linkRef?: Ref<HTMLElement>;
}

export function Breadcrumb({
  children,
  id,
  href,
  target,
  rel,
  routerOptions,
  isCurrent: isCurrentProp,
  'aria-current': ariaCurrent,
  isDisabled: isDisabledProp,
  linkClassName,
  linkRef,
  ...domProps
}: BreadcrumbProps) {
  const context = useContext(BreadcrumbContext);
  const isCurrent = isCurrentProp ?? context?.isCurrent ?? false;
  const isDisabled = Boolean(isDisabledProp || context?.isDisabled);
  const { itemProps, isInteractive } = useBreadcrumbItem({
    isCurrent,
    isDisabled,
    'aria-current': ariaCurrent,
  });
  const { linkProps } = useLink({
    href,
    target,
    rel,
    routerOptions,
    isDisabled: !isInteractive,
    onPress: () => {
      if (id != null) context?.onAction?.(id);
    },
  });
  return (
    <li
      {...domProps}
      data-current={isCurrent || undefined}
      data-disabled={isDisabled || isCurrent || undefined}
    >
      {isInteractive ? (
        <a
          {...(linkProps as JSX.AnchorHTMLAttributes<HTMLAnchorElement>)}
          className={linkClassName}
          ref={linkRef as Ref<HTMLAnchorElement>}
        >
          {children}
        </a>
      ) : (
        <span {...itemProps} className={linkClassName} ref={linkRef as Ref<HTMLSpanElement>}>
          {children}
        </span>
      )}
    </li>
  );
}

export interface DialogProps
  extends
    AriaDialogProps,
    Omit<JSX.HTMLAttributes<HTMLDivElement>, keyof AriaDialogProps | 'title'> {
  children: ComponentChildren;
  title?: ComponentChildren;
  elementRef?: Ref<HTMLDivElement>;
}

export function Dialog({
  children,
  title,
  elementRef,
  id,
  role,
  isEntering,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  'aria-describedby': ariaDescribedby,
  'aria-details': ariaDetails,
  ...domProps
}: DialogProps) {
  const localRef = useRef<HTMLDivElement>(null);
  const { dialogProps, titleProps } = useDialog(
    {
      id: id as string | undefined,
      role,
      isEntering,
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledby,
      'aria-describedby': ariaDescribedby,
      'aria-details': ariaDetails,
    },
    localRef,
  );
  return (
    <div {...domProps} {...dialogProps} ref={mergeRefs(localRef, elementRef)}>
      {title != null && <h2 {...titleProps}>{title}</h2>}
      {children}
    </div>
  );
}

export interface ToolbarProps
  extends AriaToolbarProps, Omit<JSX.HTMLAttributes<HTMLDivElement>, keyof AriaToolbarProps> {
  children: ComponentChildren;
  elementRef?: Ref<HTMLDivElement>;
}

export function Toolbar({
  children,
  elementRef,
  orientation,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  ...domProps
}: ToolbarProps) {
  const localRef = useRef<HTMLDivElement>(null);
  const { toolbarProps } = useToolbar(
    { orientation, 'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledby },
    localRef,
  );
  return (
    <div
      {...mergeProps<Record<string, unknown>>(
        domProps as Record<string, unknown>,
        toolbarProps as Record<string, unknown>,
      )}
      data-orientation={orientation ?? 'horizontal'}
      ref={mergeRefs(localRef, elementRef)}
    >
      {children}
    </div>
  );
}
