/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import type {
  JSX,
  RefObject,
  TargetedEvent,
  TargetedFocusEvent,
  TargetedKeyboardEvent,
  TargetedMouseEvent,
} from '../preactTypes';
import { useEffect, useRef } from 'preact/hooks';
import { useLocalizedStringFormatter, type LocalizedString } from '../i18n/localizedStrings';
import { useId } from '../utils/useId';
import { announce } from './announce';

export type ComboBoxMenuTrigger = 'focus' | 'input' | 'manual';
export type ComboBoxFocusStrategy = 'first' | 'last';

export interface AriaComboBoxProps {
  isOpen: boolean;
  isDisabled?: boolean;
  isReadOnly?: boolean;
  isRequired?: boolean;
  isInvalid?: boolean;
  inputValue: string;
  inputId: string;
  listBoxId: string;
  labelId?: string;
  buttonId?: string;
  descriptionId?: string;
  errorMessageId?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  /** The DOM id of the option with virtual focus. */
  activeDescendant?: string;
  /** The interaction that opens the listbox. @default 'input' */
  menuTrigger?: ComboBoxMenuTrigger;
  /** Whether a value that does not match an option is allowed (affects Escape propagation). */
  allowsCustomValue?: boolean;
  /** Whether an option is currently selected (affects Escape propagation). */
  hasSelection?: boolean;
  /** The number of options currently shown; announced when the listbox opens or changes. */
  optionCount?: number;
  /** Elements that keep the combobox "focused" when focus moves into them. */
  buttonRef?: RefObject<Element>;
  popoverRef?: RefObject<Element>;
  onInputChange: (value: string) => void;
  /**
   * Called to open or close the listbox. `trigger` describes why it opened: typing (`'input'`),
   * focusing (`'focus'`), or the arrow keys and button (`'manual'`).
   */
  onOpenChange: (
    isOpen: boolean,
    focusStrategy?: ComboBoxFocusStrategy,
    trigger?: ComboBoxMenuTrigger,
  ) => void;
  onNavigate: (direction: 'first' | 'last' | 'next' | 'previous') => void;
  /** Selects the option with virtual focus. */
  onSelectionAction: () => void;
  /** Commits the typed value (Enter or Tab without a focused option). */
  onCommit?: () => void;
  /** Reverts the input to the selected option, or clears it (Escape). */
  onRevert?: () => void;
  /** Moves virtual focus back to the input (ArrowLeft/ArrowRight). */
  onClearFocus?: () => void;
  /** Called when focus enters or leaves the combobox (input, button, and listbox). */
  onFocusChange?: (isFocused: boolean) => void;
}

const strings: Record<string, Record<string, LocalizedString>> = {
  'en-US': {
    buttonLabel: 'Show suggestions',
    listboxLabel: 'Suggestions',
    countAnnouncement: (variables, formatter) =>
      `${formatter!.plural(Number(variables?.optionCount), {
        one: () => `${formatter!.number(Number(variables?.optionCount))} option`,
        other: () => `${formatter!.number(Number(variables?.optionCount))} options`,
      })} available.`,
  },
  'de-DE': {
    buttonLabel: 'Empfehlungen anzeigen',
    listboxLabel: 'Empfehlungen',
    countAnnouncement: (variables, formatter) =>
      `${formatter!.plural(Number(variables?.optionCount), {
        one: () => `${formatter!.number(Number(variables?.optionCount))} Option`,
        other: () => `${formatter!.number(Number(variables?.optionCount))} Optionen`,
      })} verfügbar.`,
  },
  'es-ES': {
    buttonLabel: 'Mostrar sugerencias',
    listboxLabel: 'Sugerencias',
    countAnnouncement: (variables, formatter) =>
      `${formatter!.plural(Number(variables?.optionCount), {
        one: () => `${formatter!.number(Number(variables?.optionCount))} opción`,
        other: () => `${formatter!.number(Number(variables?.optionCount))} opciones`,
      })} disponible(s).`,
  },
  'fr-FR': {
    buttonLabel: 'Afficher les suggestions',
    listboxLabel: 'Suggestions',
    countAnnouncement: (variables, formatter) =>
      `${formatter!.plural(Number(variables?.optionCount), {
        one: () => `${formatter!.number(Number(variables?.optionCount))} option`,
        other: () => `${formatter!.number(Number(variables?.optionCount))} options`,
      })} disponible(s).`,
  },
  'nl-NL': {
    buttonLabel: 'Suggesties weergeven',
    listboxLabel: 'Suggesties',
    countAnnouncement: (variables, formatter) =>
      `${formatter!.plural(Number(variables?.optionCount), {
        one: () => `${formatter!.number(Number(variables?.optionCount))} optie`,
        other: () => `${formatter!.number(Number(variables?.optionCount))} opties`,
      })} beschikbaar.`,
  },
};

function joinIds(...ids: Array<string | null | undefined | false>) {
  return ids.filter(Boolean).join(' ') || undefined;
}

function contains(ref: RefObject<Element> | undefined, target: EventTarget | null) {
  return !!ref?.current && target instanceof Node && ref.current.contains(target);
}

export function useComboBox(props: AriaComboBoxProps) {
  const { isOpen, isDisabled, isReadOnly, menuTrigger = 'input' } = props;
  const stringFormatter = useLocalizedStringFormatter(strings, 'preact-a11y/combobox');
  const buttonId = useId(props.buttonId);
  const labelledBy = props['aria-labelledby'] ?? props.labelId;

  // Announce the number of options when the listbox opens without a focused option, and when
  // the number of options changes while it is open.
  const lastOpen = useRef(isOpen);
  const lastCount = useRef(props.optionCount);
  useEffect(() => {
    const count = props.optionCount;
    if (
      count != null &&
      isOpen &&
      ((isOpen !== lastOpen.current && !props.activeDescendant) || count !== lastCount.current)
    ) {
      announce(stringFormatter.format('countAnnouncement', { optionCount: count }));
    }
    lastOpen.current = isOpen;
    lastCount.current = count;
  });

  function onKeyDown(event: TargetedKeyboardEvent<HTMLInputElement>) {
    if (isReadOnly || isDisabled) return;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault();
        const next = event.key === 'ArrowDown';
        if (!isOpen) props.onOpenChange(true, next ? 'first' : 'last', 'manual');
        else props.onNavigate(next ? 'next' : 'previous');
        return;
      }
      case 'Home':
      case 'End':
        if (!isOpen) return;
        event.preventDefault();
        props.onNavigate(event.key === 'Home' ? 'first' : 'last');
        return;
      case 'ArrowLeft':
      case 'ArrowRight':
        props.onClearFocus?.();
        return;
      case 'Enter':
        if (event.isComposing) return;
        if (isOpen) event.preventDefault();
        if (isOpen && props.activeDescendant) props.onSelectionAction();
        else if (props.onCommit) props.onCommit();
        else if (isOpen) props.onOpenChange(false);
        return;
      case 'Tab':
        if (!isOpen) return;
        if (props.activeDescendant) props.onSelectionAction();
        else if (props.onCommit) props.onCommit();
        else props.onOpenChange(false);
        return;
      case 'Escape': {
        if (isOpen) event.preventDefault();
        // Let Escape reach a parent dialog unless it is clearing typed, unmatched text.
        const shouldContinue =
          !isOpen && (props.hasSelection || props.inputValue === '' || props.allowsCustomValue);
        if (!shouldContinue) event.stopPropagation();
        if (props.onRevert) props.onRevert();
        else if (isOpen) props.onOpenChange(false);
        return;
      }
    }
  }

  return {
    labelProps: {
      id: props.labelId,
      htmlFor: props.inputId,
    },
    inputProps: {
      id: props.inputId,
      role: 'combobox' as const,
      type: 'text' as const,
      autoComplete: 'off',
      autoCorrect: 'off',
      spellcheck: false,
      disabled: isDisabled,
      readOnly: isReadOnly,
      value: props.inputValue,
      'aria-autocomplete': 'list',
      'aria-controls': isOpen ? props.listBoxId : undefined,
      'aria-expanded': isOpen,
      'aria-label': props['aria-label'],
      'aria-labelledby': labelledBy,
      'aria-describedby': joinIds(
        props['aria-describedby'],
        props.descriptionId,
        props.isInvalid && props.errorMessageId,
      ),
      'aria-invalid': props.isInvalid || undefined,
      'aria-activedescendant': isOpen ? props.activeDescendant : undefined,
      onInput(event: TargetedEvent<HTMLInputElement, Event>) {
        props.onInputChange(event.currentTarget.value);
        if (menuTrigger !== 'manual' && !isReadOnly) props.onOpenChange(true, undefined, 'input');
      },
      onFocus(event: TargetedFocusEvent<HTMLInputElement>) {
        if (
          contains(props.buttonRef, event.relatedTarget) ||
          contains(props.popoverRef, event.relatedTarget)
        ) {
          return;
        }
        props.onFocusChange?.(true);
        if (menuTrigger === 'focus' && !isReadOnly && !isDisabled) {
          props.onOpenChange(true, undefined, 'focus');
        }
      },
      onBlur(event: TargetedFocusEvent<HTMLInputElement>) {
        if (
          contains(props.buttonRef, event.relatedTarget) ||
          contains(props.popoverRef, event.relatedTarget)
        ) {
          return;
        }
        props.onFocusChange?.(false);
      },
      onKeyDown,
    } satisfies JSX.InputHTMLAttributes<HTMLInputElement>,
    buttonProps: {
      id: buttonId,
      type: 'button',
      tabIndex: -1,
      disabled: isDisabled || isReadOnly,
      'aria-label': stringFormatter.format('buttonLabel'),
      'aria-labelledby': joinIds(buttonId, labelledBy),
      'aria-controls': isOpen ? props.listBoxId : undefined,
      'aria-expanded': isOpen,
      'aria-haspopup': 'listbox',
      onMouseDown(event: TargetedMouseEvent<HTMLButtonElement>) {
        // Keep focus (and the caret) in the input.
        event.preventDefault();
      },
      onClick(event: TargetedMouseEvent<HTMLButtonElement>) {
        if (isDisabled || isReadOnly) return;
        const input = document.getElementById(props.inputId);
        input?.focus();
        props.onOpenChange(!isOpen, event.detail === 0 ? 'first' : undefined, 'manual');
      },
    } satisfies JSX.ButtonHTMLAttributes<HTMLButtonElement>,
    listBoxProps: {
      id: props.listBoxId,
      role: 'listbox' as const,
      'aria-label': stringFormatter.format('listboxLabel'),
      'aria-labelledby': joinIds(props.listBoxId, labelledBy),
    } satisfies JSX.HTMLAttributes<HTMLDivElement>,
    descriptionProps: { id: props.descriptionId } satisfies JSX.HTMLAttributes<HTMLElement>,
    errorMessageProps: { id: props.errorMessageId } satisfies JSX.HTMLAttributes<HTMLElement>,
  };
}
