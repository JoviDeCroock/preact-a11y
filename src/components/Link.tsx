import type { ComponentChildren, Ref } from 'preact';
import type { JSX } from '../preactTypes';
import { useLink, type AriaLinkProps } from '../hooks/useLink';
import { useFocusRing } from '../interactions/useFocus';
import { useHover } from '../interactions/useHover';
import { mergeProps } from '../utils/mergeProps';
import { useObjectRef } from '../utils/useObjectRef';

type LinkHookProps = Omit<
  AriaLinkProps,
  'elementType' | 'onFocus' | 'onBlur' | 'onKeyDown' | 'onKeyUp'
>;

export interface LinkProps
  extends
    LinkHookProps,
    Omit<JSX.AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkHookProps | 'children'> {
  children: ComponentChildren;
  elementRef?: Ref<HTMLAnchorElement>;
}

const HOOK_PROP_NAMES = [
  'href',
  'hrefLang',
  'target',
  'rel',
  'download',
  'ping',
  'referrerPolicy',
  'routerOptions',
  'isDisabled',
  'onPress',
  'onPressStart',
  'onPressEnd',
  'onPressUp',
  'onPressChange',
  'onClick',
  'autoFocus',
  'excludeFromTabOrder',
  'onFocusChange',
] as const;

/**
 * A link allows a user to navigate to another page or resource within a web page or
 * application. Exposes `data-pressed`, `data-hovered`, `data-focused`, `data-focus-visible`,
 * `data-current`, and `data-disabled`.
 */
export function Link({ children, elementRef, ...props }: LinkProps) {
  const ref = useObjectRef<HTMLAnchorElement>(elementRef);
  const hookProps: Record<string, unknown> = {};
  const domProps: Record<string, unknown> = { ...props };
  for (const name of HOOK_PROP_NAMES) {
    if (name in props) {
      hookProps[name] = (props as Record<string, unknown>)[name];
      delete domProps[name];
    }
  }
  for (const key in props) {
    if (key.startsWith('aria-') || key === 'id') {
      hookProps[key] = (props as Record<string, unknown>)[key];
    }
  }

  const isDisabled = props.isDisabled;
  const { isPressed, linkProps } = useLink(hookProps as AriaLinkProps, ref);
  const { focusProps, isFocused, isFocusVisible } = useFocusRing({ autoFocus: props.autoFocus });
  const { hoverProps, isHovered } = useHover({ isDisabled });
  const merged = mergeProps<Record<string, unknown>>(
    domProps,
    linkProps as Record<string, unknown>,
    focusProps as Record<string, unknown>,
    hoverProps as Record<string, unknown>,
  );

  return (
    <a
      {...merged}
      data-disabled={isDisabled || undefined}
      data-pressed={isPressed || undefined}
      data-hovered={isHovered || undefined}
      data-focused={isFocused || undefined}
      data-focus-visible={isFocusVisible || undefined}
      data-current={props['aria-current'] ? true : undefined}
      ref={ref}
    >
      {children}
    </a>
  );
}
