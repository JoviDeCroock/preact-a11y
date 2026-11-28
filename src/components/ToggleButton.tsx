import type { ComponentChildren, Ref } from 'preact';
import type { JSX } from '../preactTypes';
import { useToggleButton, type AriaToggleButtonProps } from '../hooks/useToggleButton';
import { useFocusRing } from '../interactions/useFocus';
import { useHover } from '../interactions/useHover';
import { mergeProps } from '../utils/mergeProps';
import { useObjectRef } from '../utils/useObjectRef';

type ToggleButtonHookProps = Omit<
  AriaToggleButtonProps,
  'elementType' | 'href' | 'target' | 'rel' | 'onFocus' | 'onBlur' | 'onKeyDown' | 'onKeyUp'
>;

export interface ToggleButtonProps
  extends
    ToggleButtonHookProps,
    Omit<
      JSX.ButtonHTMLAttributes<HTMLButtonElement>,
      keyof ToggleButtonHookProps | 'children' | 'disabled'
    > {
  children?: ComponentChildren;
  elementRef?: Ref<HTMLButtonElement>;
}

const HOOK_PROP_NAMES = [
  'isSelected',
  'defaultSelected',
  'onChange',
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
 * A toggle button allows a user to toggle a selection on or off. Exposes `data-selected`,
 * `data-pressed`, `data-hovered`, `data-focused`, `data-focus-visible`, and `data-disabled`.
 */
export function ToggleButton({ children, elementRef, ...props }: ToggleButtonProps) {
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
  const result = useToggleButton(hookProps as AriaToggleButtonProps, ref);
  const { focusProps, isFocused, isFocusVisible } = useFocusRing({ autoFocus: props.autoFocus });
  const { hoverProps, isHovered } = useHover({ isDisabled });
  const merged = mergeProps<Record<string, unknown>>(
    domProps,
    result.buttonProps as Record<string, unknown>,
    focusProps as Record<string, unknown>,
    hoverProps as Record<string, unknown>,
  );

  return (
    <button
      {...merged}
      data-disabled={isDisabled || undefined}
      data-pressed={result.isPressed || undefined}
      data-selected={result.isSelected || undefined}
      data-hovered={isHovered || undefined}
      data-focused={isFocused || undefined}
      data-focus-visible={isFocusVisible || undefined}
      ref={ref}
    >
      {children}
    </button>
  );
}
