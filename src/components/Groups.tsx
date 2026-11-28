import { createContext } from 'preact';
import type { ComponentChildren, Ref } from 'preact';
import { useContext, useRef } from 'preact/hooks';
import { useComponentValidationBehavior } from '../forms/Form';
import { resolveErrorMessage } from '../forms/useFormValidation';
import {
  useCheckboxGroup,
  useCheckboxGroupItem,
  type AriaCheckboxGroupProps,
  type CheckboxGroupState,
} from '../groups/useCheckboxGroup';
import {
  useToggleButtonGroup,
  useToggleButtonGroupItem,
  useToggleGroupState,
  type AriaToggleButtonGroupProps,
  type ToggleGroupState,
} from '../groups/useToggleButtonGroup';
import { mergeProps } from '../utils/mergeProps';
import { mergeRefs } from '../utils/mergeRefs';
import type { CheckboxProps } from './Checkbox';
import type { ToggleButtonProps } from './ToggleButton';

const CheckboxContext = /* @__PURE__ */ createContext<CheckboxGroupState | null>(null);

export interface CheckboxGroupProps extends Omit<
  AriaCheckboxGroupProps,
  'value' | 'defaultValue' | 'onChange'
> {
  children: ComponentChildren;
  value?: Iterable<string>;
  defaultValue?: Iterable<string>;
  className?: string;
  onChange?: (values: Set<string>) => void;
}

/** An unstyled group of checkboxes sharing a name, selection, and validation. */
export function CheckboxGroup({
  children,
  value,
  defaultValue,
  className,
  label,
  description,
  errorMessage,
  isRequired,
  isDisabled = false,
  isReadOnly = false,
  orientation = 'vertical',
  validationBehavior,
  onChange,
  ...props
}: CheckboxGroupProps) {
  const behavior = useComponentValidationBehavior(validationBehavior);
  const result = useCheckboxGroup({
    ...props,
    label,
    description,
    errorMessage,
    isRequired,
    isDisabled,
    isReadOnly,
    orientation,
    validationBehavior: behavior,
    value: value === undefined ? undefined : [...value],
    defaultValue: defaultValue === undefined ? undefined : [...defaultValue],
    onChange: onChange && ((next) => onChange(new Set(next))),
  });
  const error = result.isInvalid
    ? resolveErrorMessage(errorMessage, {
        isInvalid: result.isInvalid,
        validationErrors: result.validationErrors,
        validationDetails: result.validationDetails,
      })
    : null;
  return (
    <div
      {...result.groupProps}
      className={className}
      data-disabled={isDisabled || undefined}
      data-invalid={result.isInvalid || undefined}
      data-orientation={orientation}
      data-readonly={isReadOnly || undefined}
      data-required={isRequired || undefined}
    >
      {label != null && <span {...result.labelProps}>{label}</span>}
      <CheckboxContext.Provider value={result.state}>{children}</CheckboxContext.Provider>
      {description != null && <div {...result.descriptionProps}>{description}</div>}
      {error != null && error !== false && <div {...result.errorMessageProps}>{error}</div>}
    </div>
  );
}

export interface CheckboxGroupItemProps extends Omit<
  CheckboxProps,
  'isSelected' | 'defaultSelected' | 'name'
> {
  value: string;
}

/** A checkbox rendered inside a `CheckboxGroup`. */
export function CheckboxGroupItem({
  children,
  className,
  elementRef,
  inputClassName,
  id,
  value,
  isIndeterminate,
  isDisabled,
  isReadOnly,
  isRequired,
  isInvalid,
  validationState,
  validationBehavior,
  validate,
  form,
  description,
  errorMessage,
  onChange,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  'aria-describedby': ariaDescribedby,
  'aria-details': ariaDetails,
  'aria-errormessage': ariaErrormessage,
  'aria-controls': ariaControls,
  ...inputDOMProps
}: CheckboxGroupItemProps) {
  const group = useContext(CheckboxContext);
  if (!group) throw new Error('CheckboxGroupItem must be rendered inside <CheckboxGroup>.');
  const localRef = useRef<HTMLInputElement>(null);
  const result = useCheckboxGroupItem(
    {
      id,
      value,
      isIndeterminate,
      isDisabled,
      isReadOnly,
      isRequired,
      isInvalid,
      validationState,
      validationBehavior,
      validate,
      form,
      description,
      errorMessage,
      onChange,
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledby,
      'aria-describedby': ariaDescribedby,
      'aria-details': ariaDetails,
      'aria-errormessage': ariaErrormessage,
      'aria-controls': ariaControls,
    },
    group,
    localRef,
  );
  const error =
    result.isInvalid && errorMessage != null
      ? resolveErrorMessage(errorMessage, {
          isInvalid: result.isInvalid,
          validationErrors: result.validationErrors,
          validationDetails: result.validationDetails,
        })
      : null;
  return (
    <>
      <label
        className={className}
        data-disabled={result.isDisabled || undefined}
        data-indeterminate={isIndeterminate || undefined}
        data-invalid={result.isInvalid || undefined}
        data-readonly={result.isReadOnly || undefined}
        data-required={(isRequired ?? group.isRequired) || undefined}
        data-selected={result.isSelected || undefined}
      >
        <input
          {...inputDOMProps}
          {...result.inputProps}
          className={inputClassName}
          ref={mergeRefs(localRef, elementRef)}
        />
        {children}
      </label>
      {description != null && <div {...result.descriptionProps}>{description}</div>}
      {error != null && error !== false && <div {...result.errorMessageProps}>{error}</div>}
    </>
  );
}

const ToggleContext = /* @__PURE__ */ createContext<ToggleGroupState | null>(null);

export interface ToggleButtonGroupProps extends AriaToggleButtonGroupProps {
  children: ComponentChildren;
  /** @default 'single' */
  selectionMode?: 'single' | 'multiple';
  value?: Iterable<string>;
  defaultValue?: Iterable<string>;
  /** Alias of `value`, matching React Aria Components. */
  selectedKeys?: Iterable<string>;
  /** Alias of `defaultValue`, matching React Aria Components. */
  defaultSelectedKeys?: Iterable<string>;
  disallowEmptySelection?: boolean;
  className?: string;
  elementRef?: Ref<HTMLDivElement>;
  onChange?: (values: Set<string>) => void;
  /** Alias of `onChange`, matching React Aria Components. */
  onSelectionChange?: (keys: Set<string>) => void;
}

/**
 * An unstyled group of toggle buttons. Single selection is exposed as a `radiogroup` of radios;
 * multiple selection as a `toolbar` of pressed buttons.
 */
export function ToggleButtonGroup({
  children,
  selectionMode = 'single',
  value,
  defaultValue,
  selectedKeys,
  defaultSelectedKeys,
  disallowEmptySelection,
  isDisabled = false,
  orientation = 'horizontal',
  className,
  elementRef,
  onChange,
  onSelectionChange,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
}: ToggleButtonGroupProps) {
  const state = useToggleGroupState({
    selectionMode,
    selectedKeys: value ?? selectedKeys,
    defaultSelectedKeys: defaultValue ?? defaultSelectedKeys,
    disallowEmptySelection,
    isDisabled,
    onSelectionChange(keys) {
      onChange?.(keys);
      onSelectionChange?.(keys);
    },
  });
  const localRef = useRef<HTMLDivElement>(null);
  const { groupProps } = useToggleButtonGroup(
    { orientation, isDisabled, 'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledby },
    state,
    localRef,
  );
  return (
    <ToggleContext.Provider value={state}>
      <div
        {...groupProps}
        className={className}
        data-disabled={isDisabled || undefined}
        data-orientation={orientation}
        ref={mergeRefs(localRef, elementRef)}
      >
        {children}
      </div>
    </ToggleContext.Provider>
  );
}

export interface ToggleButtonGroupItemProps extends Omit<
  ToggleButtonProps,
  'isSelected' | 'defaultSelected' | 'onChange'
> {
  id: string;
}

/** A toggle button rendered inside a `ToggleButtonGroup`. */
export function ToggleButtonGroupItem({
  id,
  children,
  elementRef,
  isDisabled,
  onPress,
  onPressStart,
  onPressEnd,
  onPressUp,
  onPressChange,
  type,
  ...domProps
}: ToggleButtonGroupItemProps) {
  const group = useContext(ToggleContext);
  if (!group) throw new Error('ToggleButtonGroupItem must be rendered inside <ToggleButtonGroup>.');
  const localRef = useRef<HTMLButtonElement>(null);
  const result = useToggleButtonGroupItem(
    { id, isDisabled, onPress, onPressStart, onPressEnd, onPressUp, onPressChange, type },
    group,
    localRef,
  );
  return (
    <button
      {...mergeProps<Record<string, unknown>>(
        domProps as Record<string, unknown>,
        result.buttonProps as Record<string, unknown>,
      )}
      data-disabled={isDisabled || group.isDisabled || undefined}
      data-pressed={result.isPressed || undefined}
      data-selected={result.isSelected || undefined}
      data-toggle-key={id}
      ref={mergeRefs(localRef, elementRef)}
    >
      {children}
    </button>
  );
}
