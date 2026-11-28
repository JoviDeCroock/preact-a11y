import type { ComponentChildren } from 'preact';
import { toChildArray } from 'preact';
import type { TargetedEvent } from '../preactTypes';
import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import {
  useComboBox,
  type ComboBoxFocusStrategy,
  type ComboBoxMenuTrigger,
} from '../combobox/useComboBox';
import { useFilter } from '../i18n/formatters';
import { useInteractOutside } from '../interactions/useInteractOutside';

export interface ComboBoxItemProps {
  id: string;
  children: string;
  /** A string used for filtering when it differs from `children`. */
  textValue?: string;
  isDisabled?: boolean;
}

/** Declares a combobox option. Rendered by the parent `ComboBox`. */
export function ComboBoxItem(_props: ComboBoxItemProps) {
  return null;
}

export interface ComboBoxProps {
  children: ComponentChildren;
  label?: ComponentChildren;
  inputValue?: string;
  defaultInputValue?: string;
  selectedKey?: string | null;
  defaultSelectedKey?: string;
  disabledKeys?: Iterable<string>;
  /** The interaction that opens the listbox. @default 'input' */
  menuTrigger?: ComboBoxMenuTrigger;
  /** Whether the input may contain text that does not match an option. */
  allowsCustomValue?: boolean;
  /** Whether the listbox stays open (showing `renderEmptyState`) with no matching options. */
  allowsEmptyCollection?: boolean;
  /** Whether keyboard navigation wraps around. @default false */
  shouldFocusWrap?: boolean;
  /** Custom filter; defaults to a locale-aware, case- and accent-insensitive `contains`. */
  defaultFilter?: (textValue: string, inputValue: string) => boolean;
  /** Whether the text or the key of the selected option is submitted. @default 'key' */
  formValue?: 'text' | 'key';
  isDisabled?: boolean;
  isReadOnly?: boolean;
  isRequired?: boolean;
  isInvalid?: boolean;
  /** `'native'` blocks form submission when required and empty. @default 'native' */
  validationBehavior?: 'aria' | 'native';
  description?: ComponentChildren;
  errorMessage?: ComponentChildren;
  placeholder?: string;
  name?: string;
  form?: string;
  autoFocus?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  className?: string;
  inputClassName?: string;
  buttonClassName?: string;
  listBoxClassName?: string;
  renderEmptyState?: () => ComponentChildren;
  onInputChange?: (value: string) => void;
  onSelectionChange?: (key: string | null) => void;
  onOpenChange?: (isOpen: boolean, menuTrigger?: ComboBoxMenuTrigger) => void;
  onFocus?: () => void;
  onBlur?: () => void;
}

export function ComboBox(props: ComboBoxProps) {
  const {
    menuTrigger = 'input',
    allowsCustomValue = false,
    allowsEmptyCollection = false,
    shouldFocusWrap = false,
    validationBehavior = 'native',
    isReadOnly,
    isDisabled,
  } = props;
  const items = useMemo(
    () =>
      toChildArray(props.children).flatMap((child) =>
        typeof child === 'object' && child != null && 'props' in child
          ? [child.props as ComboBoxItemProps]
          : [],
      ),
    [props.children],
  );
  const disabledKeys = new Set(props.disabledKeys);
  const isItemDisabled = (item: ComboBoxItemProps) =>
    !!item.isDisabled || disabledKeys.has(item.id);
  const textOf = (key: string | null | undefined) =>
    key == null ? '' : (items.find((item) => item.id === key)?.children ?? '');

  const [uncontrolledKey, setUncontrolledKey] = useState<string | null>(
    props.defaultSelectedKey ?? null,
  );
  const selectedKey = props.selectedKey !== undefined ? props.selectedKey : uncontrolledKey;
  const [initialInput] = useState(
    () => props.defaultInputValue ?? textOf(props.selectedKey ?? props.defaultSelectedKey),
  );
  const [initialKey] = useState(() => props.selectedKey ?? props.defaultSelectedKey ?? null);
  const [uncontrolledInput, setUncontrolledInput] = useState(initialInput);
  const inputValue = props.inputValue ?? uncontrolledInput;
  const [isOpen, setIsOpen] = useState(false);
  const [showAllItems, setShowAllItems] = useState(false);
  const [focusedKey, setFocusedKey] = useState<string>();
  const [nativeError, setNativeError] = useState<string>();
  const { contains } = useFilter({ sensitivity: 'base' });
  const filter = props.defaultFilter ?? contains;
  const filtered = inputValue
    ? items.filter((item) => filter(item.textValue ?? item.children, inputValue))
    : items;
  const displayed = showAllItems ? items : filtered;
  const enabled = displayed.filter((item) => !isItemDisabled(item));
  const focusedItem = isOpen ? enabled.find((item) => item.id === focusedKey) : undefined;
  const isInvalid = !!props.isInvalid || nativeError != null;

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listBoxRef = useRef<HTMLDivElement>(null);
  const isFocused = useRef(false);
  const generatedId = useId();
  const labelId = `preact-a11y-combobox-label-${generatedId}`;
  const inputId = `preact-a11y-combobox-input-${generatedId}`;
  const listBoxId = `preact-a11y-combobox-listbox-${generatedId}`;
  const buttonId = `preact-a11y-combobox-button-${generatedId}`;
  const descriptionId = `preact-a11y-combobox-description-${generatedId}`;
  const errorMessageId = `preact-a11y-combobox-error-${generatedId}`;
  const optionId = (key: string) => `${listBoxId}-option-${key}`;

  function setInput(value: string) {
    if (props.inputValue === undefined) setUncontrolledInput(value);
    if (value !== inputValue) props.onInputChange?.(value);
  }

  function setSelection(key: string | null) {
    if (props.selectedKey === undefined) setUncontrolledKey(key);
    props.onSelectionChange?.(key);
  }

  function setOpen(next: boolean, trigger?: ComboBoxMenuTrigger) {
    if (next === isOpen) return;
    setIsOpen(next);
    if (!next) {
      setFocusedKey(undefined);
      setShowAllItems(false);
    }
    props.onOpenChange?.(next, next ? trigger : undefined);
  }

  function open(strategy: ComboBoxFocusStrategy | undefined, trigger: ComboBoxMenuTrigger) {
    const displayAll = trigger === 'manual' || (trigger === 'focus' && menuTrigger === 'focus');
    const list = displayAll ? items : filtered;
    if (!allowsEmptyCollection && list.length === 0) return;
    setShowAllItems(displayAll);
    const candidates = list.filter((item) => !isItemDisabled(item));
    const selected = candidates.find((item) => item.id === selectedKey);
    const target =
      selected ??
      (strategy === 'last'
        ? candidates.at(-1)
        : strategy === 'first' || (trigger === 'input' && !allowsCustomValue)
          ? candidates[0]
          : undefined);
    setFocusedKey(target?.id);
    setOpen(true, trigger);
  }

  /** Resets the input to the selected option and closes. */
  function commitSelection() {
    setInput(textOf(selectedKey));
    setOpen(false);
  }

  function commitCustomValue() {
    if (selectedKey !== null) setSelection(null);
    setOpen(false);
  }

  function commitValue() {
    if (allowsCustomValue && inputValue !== textOf(selectedKey)) commitCustomValue();
    else commitSelection();
  }

  function selectItem(item: ComboBoxItemProps | undefined) {
    if (!item || isItemDisabled(item)) return;
    setNativeError(undefined);
    setSelection(item.id);
    setInput(item.children);
    setOpen(false);
    inputRef.current?.focus();
  }

  function navigate(direction: 'first' | 'last' | 'next' | 'previous') {
    if (!enabled.length) return;
    const index = enabled.findIndex((item) => item.id === focusedKey);
    let next: ComboBoxItemProps | undefined;
    if (direction === 'first') next = enabled[0];
    else if (direction === 'last') next = enabled.at(-1);
    else if (direction === 'next') {
      next =
        index < 0
          ? enabled[0]
          : (enabled[index + 1] ?? (shouldFocusWrap ? enabled[0] : enabled[index]));
    } else {
      next =
        index < 0
          ? enabled.at(-1)
          : (enabled[index - 1] ?? (shouldFocusWrap ? enabled.at(-1) : enabled[index]));
    }
    if (next) {
      setFocusedKey(next.id);
      document.getElementById(optionId(next.id))?.scrollIntoView?.({ block: 'nearest' });
    }
  }

  // Keep the open state consistent with the filtered collection while typing.
  useEffect(() => {
    if (isOpen && !showAllItems && !allowsEmptyCollection && filtered.length === 0) {
      setOpen(false);
    }
  }, [filtered.length, isOpen, showAllItems]);

  // Keep uncontrolled input text in sync with a controlled selection.
  const lastSelectedKey = useRef(selectedKey);
  useEffect(() => {
    if (selectedKey !== lastSelectedKey.current && props.inputValue === undefined) {
      if (selectedKey != null || !allowsCustomValue) setUncontrolledInput(textOf(selectedKey));
    }
    lastSelectedKey.current = selectedKey;
  }, [selectedKey]);

  // Form reset restores the default selection and text.
  useEffect(() => {
    const formElement = inputRef.current?.form;
    if (!formElement) return;
    const onReset = () =>
      queueMicrotask(() => {
        if (props.selectedKey === undefined) setUncontrolledKey(initialKey);
        if (props.inputValue === undefined) setUncontrolledInput(initialInput);
        setNativeError(undefined);
      });
    formElement.addEventListener('reset', onReset);
    return () => formElement.removeEventListener('reset', onReset);
  }, []);

  const result = useComboBox({
    isOpen,
    isDisabled,
    isReadOnly,
    isRequired: props.isRequired,
    isInvalid,
    inputValue,
    inputId,
    listBoxId,
    buttonId,
    labelId: props.label != null ? labelId : undefined,
    descriptionId: props.description != null ? descriptionId : undefined,
    errorMessageId: props.errorMessage != null || nativeError ? errorMessageId : undefined,
    'aria-label': props['aria-label'],
    'aria-labelledby': props['aria-labelledby'],
    'aria-describedby': props['aria-describedby'],
    activeDescendant: focusedItem ? optionId(focusedItem.id) : undefined,
    menuTrigger,
    allowsCustomValue,
    hasSelection: selectedKey != null,
    optionCount: isOpen ? displayed.length : undefined,
    buttonRef,
    popoverRef: listBoxRef,
    onInputChange(value) {
      setInput(value);
      setShowAllItems(false);
      // Clearing the input clears the selection.
      if (value === '' && selectedKey !== null) setSelection(null);
      const next = value
        ? items.filter((item) => filter(item.textValue ?? item.children, value))
        : items;
      // Without custom values, the first match gets virtual focus so Enter picks it.
      setFocusedKey(allowsCustomValue ? undefined : next.find((item) => !isItemDisabled(item))?.id);
    },
    onOpenChange(next, strategy, trigger = 'manual') {
      if (!next) {
        setOpen(false);
        return;
      }
      if (trigger === 'input') {
        const value = inputRef.current?.value ?? inputValue;
        const list = value
          ? items.filter((item) => filter(item.textValue ?? item.children, value))
          : items;
        if (!isOpen && (allowsEmptyCollection || list.length > 0)) setOpen(true, 'input');
        return;
      }
      if (trigger === 'manual' && isOpen && strategy === undefined) {
        // The button toggles the listbox closed.
        setOpen(false);
        return;
      }
      if (!isOpen) open(strategy, trigger);
    },
    onNavigate: navigate,
    onSelectionAction() {
      if (focusedItem?.id === selectedKey) {
        // Re-selecting the selected option still notifies and resets the text.
        setSelection(selectedKey);
        commitSelection();
        return;
      }
      selectItem(focusedItem);
    },
    onCommit: commitValue,
    onRevert() {
      if (allowsCustomValue && selectedKey == null) commitCustomValue();
      else commitSelection();
    },
    onClearFocus: () => setFocusedKey(undefined),
    onFocusChange(focused) {
      isFocused.current = focused;
      if (focused) {
        props.onFocus?.();
        return;
      }
      props.onBlur?.();
      if (!isReadOnly) commitValue();
    },
  });

  useInteractOutside({
    ref: containerRef,
    isDisabled: !isOpen,
    onInteractOutside: () => setOpen(false),
  });

  const submitsText = allowsCustomValue || props.formValue === 'text';

  return (
    <div
      className={props.className}
      data-disabled={isDisabled || undefined}
      data-invalid={isInvalid || undefined}
      data-open={isOpen || undefined}
      data-readonly={isReadOnly || undefined}
      data-required={props.isRequired || undefined}
      ref={containerRef}
    >
      {props.label != null && <label {...result.labelProps}>{props.label}</label>}
      <input
        {...result.inputProps}
        autoFocus={props.autoFocus}
        className={props.inputClassName}
        form={props.form}
        name={submitsText ? props.name : undefined}
        placeholder={props.placeholder}
        ref={inputRef}
        required={validationBehavior === 'native' ? props.isRequired : undefined}
        aria-required={validationBehavior === 'aria' ? props.isRequired || undefined : undefined}
        onInvalid={(event: TargetedEvent<HTMLInputElement, Event>) => {
          setNativeError(event.currentTarget.validationMessage || 'Please fill out this field.');
        }}
      />
      <button {...result.buttonProps} className={props.buttonClassName} ref={buttonRef}>
        ▾
      </button>
      {props.name && !submitsText && (
        <input form={props.form} name={props.name} type="hidden" value={selectedKey ?? ''} />
      )}
      {props.description != null && (
        <div {...result.descriptionProps} slot="description">
          {props.description}
        </div>
      )}
      {isInvalid && (props.errorMessage != null || nativeError) && (
        <div {...result.errorMessageProps} slot="errorMessage">
          {props.errorMessage ?? nativeError}
        </div>
      )}
      {isOpen && (
        <div
          {...result.listBoxProps}
          className={props.listBoxClassName}
          data-empty={displayed.length === 0 || undefined}
          ref={listBoxRef}
        >
          {displayed.length === 0
            ? props.renderEmptyState?.()
            : displayed.map((item) => {
                const disabled = isItemDisabled(item);
                const isSelected = selectedKey === item.id;
                const isFocusedItem = focusedItem?.id === item.id;
                return (
                  <div
                    aria-disabled={disabled || undefined}
                    aria-selected={isSelected}
                    data-disabled={disabled || undefined}
                    data-focused={isFocusedItem || undefined}
                    data-selected={isSelected || undefined}
                    id={optionId(item.id)}
                    key={item.id}
                    role="option"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      if (disabled) return;
                      if (isSelected) {
                        setSelection(item.id);
                        commitSelection();
                        inputRef.current?.focus();
                      } else selectItem(item);
                    }}
                    onPointerMove={() => !disabled && setFocusedKey(item.id)}
                  >
                    {item.children}
                  </div>
                );
              })}
        </div>
      )}
    </div>
  );
}
