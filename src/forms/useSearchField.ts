/*
 * Portions adapted from React Aria (`useSearchField`), Copyright 2020 Adobe, licensed under the
 * Apache License 2.0. Modified for Preact by preact-a11y contributors.
 */
import type {
  JSX,
  RefObject,
  TargetedKeyboardEvent,
  TargetedMouseEvent,
  TargetedPointerEvent,
} from '../preactTypes';
import { useControlledString, useTextField, type AriaTextFieldProps } from './useTextField';
import type { ValidationResult } from './useFormValidation';

export interface AriaSearchFieldProps extends AriaTextFieldProps {
  /** Handler called when the user presses Enter. */
  onSubmit?: (value: string) => void;
  /** Handler called when the field is cleared with Escape or the clear button. */
  onClear?: () => void;
  /** The accessible label of the clear button. @default 'Clear search' */
  clearButtonAriaLabel?: string;
}

export interface SearchFieldAria extends ValidationResult {
  labelProps: JSX.LabelHTMLAttributes<HTMLLabelElement>;
  inputProps: JSX.InputHTMLAttributes<HTMLInputElement>;
  clearButtonProps: JSX.ButtonHTMLAttributes<HTMLButtonElement>;
  descriptionProps: JSX.HTMLAttributes<HTMLElement>;
  errorMessageProps: JSX.HTMLAttributes<HTMLElement>;
  /** The current search text. */
  value: string;
  /** Whether the search text is empty. */
  isEmpty: boolean;
}

/**
 * Provides the behavior and accessibility implementation for a search field: Escape clears the
 * value, Enter submits it, and a clear button that does not steal focus from the input.
 */
export function useSearchField(
  props: AriaSearchFieldProps = {},
  ref?: RefObject<HTMLInputElement>,
): SearchFieldAria {
  const { isDisabled, isReadOnly, onSubmit, onClear, type = 'search' } = props;
  const [value, setValue] = useControlledString(props.value, props.defaultValue, props.onChange);
  const isInteractive = !isDisabled && !isReadOnly;

  const { inputProps, labelProps, descriptionProps, errorMessageProps, ...validation } =
    useTextField(
      {
        ...props,
        type,
        value,
        defaultValue: props.defaultValue,
        onChange: setValue,
        onKeyDown: undefined,
      },
      ref,
    );

  function clear() {
    if (!isInteractive) return;
    setValue('');
    onClear?.();
  }

  return {
    labelProps,
    descriptionProps,
    errorMessageProps,
    ...validation,
    value,
    isEmpty: value === '',
    inputProps: {
      ...inputProps,
      onKeyDown(event: TargetedKeyboardEvent<HTMLInputElement>) {
        if (isInteractive && !event.isComposing) {
          if (event.key === 'Enter' && onSubmit) {
            event.preventDefault();
            onSubmit(value);
          } else if (event.key === 'Escape' && (value !== '' || event.currentTarget.value !== '')) {
            // Handled: don't let Escape also close a surrounding dialog or popover.
            event.preventDefault();
            event.stopPropagation();
            clear();
          }
        }
        props.onKeyDown?.(event as TargetedKeyboardEvent<HTMLElement>);
      },
    },
    clearButtonProps: {
      type: 'button',
      tabIndex: -1,
      disabled: !isInteractive,
      'aria-label': props.clearButtonAriaLabel ?? 'Clear search',
      'aria-controls': inputProps.id as string | undefined,
      onMouseDown(event: TargetedMouseEvent<HTMLButtonElement>) {
        // Keep focus in the input while pressing the button.
        event.preventDefault();
      },
      onPointerDown(event: TargetedPointerEvent<HTMLButtonElement>) {
        if (event.button === 0) ref?.current?.focus();
      },
      onClick() {
        clear();
        ref?.current?.focus();
      },
    },
  };
}
