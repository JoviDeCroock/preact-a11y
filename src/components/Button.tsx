import type { ComponentChildren, Ref } from 'preact';
import type { JSX } from '../preactTypes';
import { useButton, type AriaButtonProps } from '../hooks/useButton';
import { useFocusRing } from '../interactions/useFocus';
import { useHover } from '../interactions/useHover';
import { mergeProps } from '../utils/mergeProps';
import { useObjectRef } from '../utils/useObjectRef';

type ButtonHookProps = Omit<
  AriaButtonProps,
  'elementType' | 'href' | 'target' | 'rel' | 'onFocus' | 'onBlur' | 'onKeyDown' | 'onKeyUp'
>;

export interface ButtonProps
  extends
    ButtonHookProps,
    Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, keyof ButtonHookProps | 'disabled'> {
  children?: ComponentChildren;
  elementRef?: Ref<HTMLButtonElement>;
}

const HOOK_PROP_NAMES = [
  'isDisabled',
  'onPress',
  'onPressStart',
  'onPressEnd',
  'onPressUp',
  'onPressChange',
  'onClick',
  'preventFocusOnPress',
  'allowFocusWhenDisabled',
  'autoFocus',
  'excludeFromTabOrder',
  'onFocusChange',
  'type',
  'form',
  'formAction',
  'formEncType',
  'formMethod',
  'formNoValidate',
  'formTarget',
  'name',
  'value',
  'tabIndex',
] as const;

/**
 * A button allows a user to perform an action with a mouse, touch, or keyboard. Exposes
 * `data-pressed`, `data-hovered`, `data-focused`, `data-focus-visible`, and `data-disabled`.
 */
export function Button({ children, elementRef, ...props }: ButtonProps) {
  const ref = useObjectRef<HTMLButtonElement>(elementRef);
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
  const { buttonProps, isPressed } = useButton(hookProps as AriaButtonProps, ref);
  const { focusProps, isFocused, isFocusVisible } = useFocusRing({ autoFocus: props.autoFocus });
  const { hoverProps, isHovered } = useHover({ isDisabled });
  const merged = mergeProps<Record<string, unknown>>(
    domProps,
    buttonProps as Record<string, unknown>,
    focusProps as Record<string, unknown>,
    hoverProps as Record<string, unknown>,
  );

  return (
    <button
      {...merged}
      data-disabled={isDisabled || undefined}
      data-pressed={isPressed || undefined}
      data-hovered={isHovered || undefined}
      data-focused={isFocused || undefined}
      data-focus-visible={isFocusVisible || undefined}
      ref={ref}
    >
      {children}
    </button>
  );
}
