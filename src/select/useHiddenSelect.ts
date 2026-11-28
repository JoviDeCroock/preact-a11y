/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type { JSX, RefObject, TargetedEvent } from '../preactTypes';
import { useEffect, useRef } from 'preact/hooks';

export interface HiddenSelectOption {
  key: string;
  label: string;
  isDisabled?: boolean;
}

export interface AriaHiddenSelectProps {
  name?: string;
  /** The `<form>` element to associate the select with, by id. */
  form?: string;
  /** Describes the type of autocomplete functionality the select should provide, if any. */
  autoComplete?: string;
  selectedKey?: string | null;
  /** The selected keys when `selectionMode` is `'multiple'`. */
  selectedKeys?: Iterable<string>;
  selectionMode?: 'single' | 'multiple';
  isDisabled?: boolean;
  isRequired?: boolean;
  /**
   * `'native'` adds the `required` attribute so the form blocks submission; `'aria'` only exposes
   * the requirement to assistive technology on the visible trigger. @default 'native'
   */
  validationBehavior?: 'aria' | 'native';
  label?: string;
  /** The element focused when native validation fails (usually the visible trigger). */
  triggerRef?: RefObject<HTMLElement>;
  /** The hidden select element, used for form reset and validation listeners. */
  selectRef?: RefObject<HTMLSelectElement>;
  onChange?: (key: string) => void;
  /** Called with all selected values when the select allows multiple selection. */
  onChangeKeys?: (keys: string[]) => void;
  /** Called when the owning form is reset. */
  onReset?: () => void;
  /** Called when native constraint validation fails, with the browser's validation message. */
  onInvalid?: (message: string) => void;
}

function isFirstInvalid(select: HTMLSelectElement) {
  const form = select.form;
  if (!form) return true;
  for (const element of Array.from(form.elements)) {
    if ('validity' in element && !(element as HTMLInputElement).validity.valid) {
      return element === select;
    }
  }
  return false;
}

export function useHiddenSelect(props: AriaHiddenSelectProps) {
  const fallbackRef = useRef<HTMLSelectElement>(null);
  const selectRef = props.selectRef ?? fallbackRef;
  const latest = useRef(props);
  latest.current = props;
  const isMultiple = props.selectionMode === 'multiple';
  const values = isMultiple ? [...(props.selectedKeys ?? [])] : undefined;

  useEffect(() => {
    const form = selectRef.current?.form;
    if (!form) return;
    // Defer so the browser's own reset runs first; the owner then restores its default value.
    const onReset = () => queueMicrotask(() => latest.current.onReset?.());
    form.addEventListener('reset', onReset);
    return () => form.removeEventListener('reset', onReset);
  }, [selectRef]);

  function onChange(event: TargetedEvent<HTMLSelectElement, Event>) {
    const select = event.currentTarget;
    if (select.multiple) {
      props.onChangeKeys?.(Array.from(select.selectedOptions, (option) => option.value));
    } else {
      props.onChange?.(select.value);
    }
  }

  return {
    containerProps: {
      'aria-hidden': true,
      'data-a11y-ignore': 'aria-hidden-focus',
      'data-preact-a11y-hidden-select': '',
    } satisfies JSX.HTMLAttributes<HTMLElement> & Record<`data-${string}`, unknown>,
    selectProps: {
      ref: selectRef,
      name: props.name,
      form: props.form,
      autoComplete: props.autoComplete,
      multiple: isMultiple || undefined,
      value: isMultiple ? values : (props.selectedKey ?? ''),
      disabled: props.isDisabled,
      required: (props.validationBehavior ?? 'native') === 'native' && props.isRequired,
      'aria-label': props.label,
      tabIndex: -1,
      onChange,
      onInput: onChange,
      onInvalid(event: TargetedEvent<HTMLSelectElement, Event>) {
        const select = event.currentTarget;
        props.onInvalid?.(select.validationMessage);
        // The select is visually hidden: suppress the native bubble and focus the trigger.
        event.preventDefault();
        if (isFirstInvalid(select)) props.triggerRef?.current?.focus();
      },
    } satisfies Omit<JSX.SelectHTMLAttributes<HTMLSelectElement>, 'value'> & {
      value: string | string[] | undefined;
      ref: RefObject<HTMLSelectElement>;
    },
  };
}
