import type { ComponentChild, ComponentChildren, VNode } from 'preact';
import { toChildArray } from 'preact';
import type { TargetedKeyboardEvent } from '../preactTypes';
import { useId, useRef, useState } from 'preact/hooks';
import { useInteractOutside } from '../interactions/useInteractOutside';
import type { MenuFocusStrategy } from '../menu/useMenuTrigger';
import { HiddenSelect } from '../select/HiddenSelect';
import { useSelect } from '../select/useSelect';
import { ListBox, Option, type OptionProps } from './ListBox';

interface OptionData {
  key: string;
  label: string;
  textValue: string;
  isDisabled?: boolean;
}

function textOf(children: ComponentChildren): string {
  return toChildArray(children)
    .map((child) =>
      typeof child === 'string' || typeof child === 'number'
        ? String(child)
        : typeof child === 'object' && child && 'props' in child
          ? textOf((child as VNode<{ children?: ComponentChildren }>).props.children)
          : '',
    )
    .join('');
}

function optionData(children: ComponentChildren): OptionData[] {
  const result: OptionData[] = [];
  for (const child of toChildArray(children) as ComponentChild[]) {
    if (typeof child !== 'object' || child == null || !('props' in child)) continue;
    const props = (child as VNode<Partial<OptionProps> & { children?: ComponentChildren }>).props;
    if (props.id == null) {
      // Sections and other wrappers: collect nested options.
      result.push(...optionData(props.children));
      continue;
    }
    const text = props.textValue ?? textOf(props.children).trim();
    result.push({
      key: props.id,
      label: text || String(props.id),
      textValue: text || String(props.id),
      isDisabled: props.isDisabled,
    });
  }
  return result;
}

export const SelectItem = Option;
export type SelectItemProps = OptionProps;

export interface SelectProps {
  children: ComponentChildren;
  label?: ComponentChildren;
  placeholder?: ComponentChildren;
  /** Whether a single item or multiple items can be selected. @default 'single' */
  selectionMode?: 'single' | 'multiple';
  /** The selected key (single) or keys (multiple). */
  value?: string | null | readonly string[];
  defaultValue?: string | null | readonly string[];
  onChange?: (value: string | null | string[]) => void;
  selectedKey?: string | null;
  defaultSelectedKey?: string;
  onSelectionChange?: (key: string) => void;
  disabledKeys?: Iterable<string>;
  isOpen?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  isDisabled?: boolean;
  isRequired?: boolean;
  isInvalid?: boolean;
  /** `'native'` blocks form submission when required and empty. @default 'native' */
  validationBehavior?: 'aria' | 'native';
  description?: ComponentChildren;
  errorMessage?: ComponentChildren;
  name?: string;
  form?: string;
  autoComplete?: string;
  autoFocus?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  className?: string;
  triggerClassName?: string;
  listBoxClassName?: string;
  onFocusChange?: (isFocused: boolean) => void;
}

function toArray(value: string | null | undefined | readonly string[]): string[] {
  if (value == null) return [];
  return typeof value === 'string' ? [value] : [...value];
}

export function Select({
  children,
  label,
  placeholder = 'Select an option',
  selectionMode = 'single',
  value,
  defaultValue,
  onChange,
  selectedKey,
  defaultSelectedKey,
  onSelectionChange,
  disabledKeys,
  isOpen: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  isDisabled,
  isRequired,
  isInvalid: isInvalidProp,
  validationBehavior = 'native',
  description,
  errorMessage,
  name,
  form,
  autoComplete,
  autoFocus,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  'aria-describedby': ariaDescribedby,
  className,
  triggerClassName,
  listBoxClassName,
  onFocusChange,
}: SelectProps) {
  const isMultiple = selectionMode === 'multiple';
  const controlled = value !== undefined ? value : selectedKey;
  const initial = defaultValue !== undefined ? defaultValue : defaultSelectedKey;
  const [initialKeys] = useState(() => toArray(initial));
  const [uncontrolled, setUncontrolled] = useState(initialKeys);
  const selection = controlled !== undefined ? toArray(controlled) : uncontrolled;
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const isOpen = controlledOpen ?? uncontrolledOpen;
  const [focusStrategy, setFocusStrategy] = useState<MenuFocusStrategy | undefined>(
    defaultOpen ? 'first' : undefined,
  );
  const [nativeError, setNativeError] = useState<string>();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef(isOpen);
  openRef.current = isOpen;
  const generatedId = useId();
  const labelId = `preact-a11y-select-label-${generatedId}`;
  const valueId = `preact-a11y-select-value-${generatedId}`;
  const triggerId = `preact-a11y-select-trigger-${generatedId}`;
  const listBoxId = `preact-a11y-select-listbox-${generatedId}`;
  const descriptionId = `preact-a11y-select-description-${generatedId}`;
  const errorMessageId = `preact-a11y-select-error-${generatedId}`;
  const disabled = new Set(disabledKeys);
  const options = optionData(children).map((option) =>
    disabled.has(option.key) ? { ...option, isDisabled: true } : option,
  );
  const selectedLabels = selection
    .map((key) => options.find((option) => option.key === key)?.label)
    .filter((text): text is string => text != null);
  const isInvalid = !!isInvalidProp || nativeError != null;

  function setOpen(next: boolean, strategy?: MenuFocusStrategy) {
    if (next) setFocusStrategy(strategy);
    if (next === openRef.current) return;
    openRef.current = next;
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
    if (!next) {
      const active = triggerRef.current?.ownerDocument.activeElement;
      if (
        !active ||
        active === active.ownerDocument.body ||
        containerRef.current?.contains(active)
      ) {
        queueMicrotask(() => triggerRef.current?.focus({ preventScroll: true }));
      }
    }
  }

  /** Choosing the already selected option does not change the selection but still closes. */
  function closeIfSelected(option: Element | null | undefined) {
    if (
      !isMultiple &&
      option?.getAttribute('role') === 'option' &&
      option.getAttribute('aria-selected') === 'true' &&
      option.getAttribute('aria-disabled') !== 'true'
    ) {
      setOpen(false);
    }
  }

  function commit(keys: string[]) {
    if (controlled === undefined) setUncontrolled(keys);
    setNativeError(undefined);
    if (isMultiple) {
      onChange?.(keys);
    } else {
      const key = keys[0] ?? null;
      onChange?.(key);
      if (key != null) onSelectionChange?.(key);
    }
  }

  function selectKey(key: string) {
    if (options.find((option) => option.key === key)?.isDisabled) return;
    commit([key]);
  }

  const { labelProps, triggerProps, valueProps, menuProps, descriptionProps, errorMessageProps } =
    useSelect({
      isOpen,
      isDisabled,
      isRequired,
      isInvalid,
      triggerId,
      listBoxId,
      labelId: label != null ? labelId : undefined,
      valueId,
      descriptionId: description != null ? descriptionId : undefined,
      errorMessageId: errorMessage != null || nativeError ? errorMessageId : undefined,
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledby,
      'aria-describedby': ariaDescribedby,
      selectionMode,
      items: options.map((option) => ({
        key: option.key,
        textValue: option.textValue,
        isDisabled: option.isDisabled,
      })),
      selectedKey: selection[0] ?? null,
      onSelectionChange: selectKey,
      triggerRef,
      focusStrategy,
      onOpenChange: setOpen,
    });
  useInteractOutside({
    ref: containerRef,
    isDisabled: !isOpen,
    onInteractOutside: () => setOpen(false),
  });

  return (
    <div
      className={className}
      data-disabled={isDisabled || undefined}
      data-invalid={isInvalid || undefined}
      data-open={isOpen || undefined}
      data-required={isRequired || undefined}
      ref={containerRef}
      onFocusIn={() => onFocusChange?.(true)}
      onFocusOut={(event: FocusEvent) => {
        if (!containerRef.current?.contains(event.relatedTarget as Node | null)) {
          onFocusChange?.(false);
        }
      }}
      onKeyDown={(event: TargetedKeyboardEvent<HTMLDivElement>) => {
        if (!isOpen) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
        } else if (event.key === 'Tab') {
          setOpen(false);
        } else if (event.key === 'Enter' || event.key === ' ') {
          const listbox = event.target as HTMLElement;
          const id = listbox.getAttribute?.('aria-activedescendant');
          const option = id ? listbox.ownerDocument.getElementById(id) : null;
          closeIfSelected(option);
        }
      }}
      onClick={(event: MouseEvent) => {
        if (isOpen) closeIfSelected((event.target as Element).closest?.('[role="option"]'));
      }}
    >
      {label != null && <span {...labelProps}>{label}</span>}
      <button
        {...triggerProps}
        autoFocus={autoFocus}
        className={triggerClassName}
        data-open={isOpen || undefined}
        data-pressed={isOpen || undefined}
        ref={triggerRef}
      >
        <span {...valueProps} data-placeholder={selectedLabels.length ? undefined : true}>
          {selectedLabels.length ? selectedLabels.join(', ') : placeholder}
        </span>
      </button>
      {description != null && (
        <div {...descriptionProps} slot="description">
          {description}
        </div>
      )}
      {isInvalid && (errorMessage != null || nativeError) && (
        <div {...errorMessageProps} slot="errorMessage">
          {errorMessage ?? nativeError}
        </div>
      )}
      <HiddenSelect
        autoComplete={autoComplete}
        form={form}
        isDisabled={isDisabled}
        isRequired={isRequired}
        label={label}
        name={name}
        options={options}
        selectedKey={selection[0] ?? null}
        selectedKeys={selection}
        selectionMode={selectionMode}
        triggerRef={triggerRef}
        validationBehavior={validationBehavior}
        onChange={(key) => (key ? selectKey(key) : commit([]))}
        onChangeKeys={commit}
        onInvalid={(message) => setNativeError(message || 'Please select an item in the list.')}
        onReset={() => {
          if (controlled === undefined) setUncontrolled(initialKeys);
          setNativeError(undefined);
        }}
      />
      {isOpen && (
        <ListBox
          {...menuProps}
          autoFocus={menuProps.autoFocus}
          className={listBoxClassName}
          disabledKeys={disabledKeys}
          disallowEmptySelection={!isMultiple}
          escapeKeyBehavior="none"
          elementRef={(element: HTMLDivElement | null) => {
            // Keep the id stable for aria-controls even if ListBox does not forward it.
            if (element && !element.id) element.id = listBoxId;
          }}
          selectedKeys={selection}
          selectionMode={selectionMode}
          onSelectionChange={(keys: Set<string>) => {
            if (isMultiple) {
              commit([...keys]);
              return;
            }
            const key = [...keys][0];
            if (key) selectKey(key);
            else if (selection[0]) selectKey(selection[0]);
            setOpen(false);
          }}
        >
          {children}
        </ListBox>
      )}
    </div>
  );
}
