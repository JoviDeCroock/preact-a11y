/** Splits `props` into the keys consumed by a hook and the remaining DOM props. */
export function splitProps<T extends object, K extends keyof T>(
  props: T,
  keys: readonly K[],
): [Pick<T, K>, Omit<T, K>] {
  const picked = {} as Pick<T, K>;
  const rest = { ...props } as T;
  for (const key of keys) {
    if (key in rest) {
      picked[key] = rest[key];
      delete rest[key];
    }
  }
  return [picked, rest as Omit<T, K>];
}

/** Hook props shared by text-like fields; everything else is forwarded to the `<input>`. */
export const TEXT_FIELD_KEYS = [
  'id',
  'label',
  'description',
  'errorMessage',
  'isInvalid',
  'isRequired',
  'isDisabled',
  'isReadOnly',
  'validationState',
  'validationBehavior',
  'validate',
  'value',
  'defaultValue',
  'placeholder',
  'name',
  'form',
  'type',
  'autoComplete',
  'autoCapitalize',
  'autoCorrect',
  'spellCheck',
  'inputMode',
  'enterKeyHint',
  'autoFocus',
  'excludeFromTabOrder',
  'minLength',
  'maxLength',
  'pattern',
  'inputElementType',
  'labelElementType',
  'aria-label',
  'aria-labelledby',
  'aria-describedby',
  'aria-details',
  'aria-activedescendant',
  'aria-autocomplete',
  'aria-haspopup',
  'aria-controls',
  'aria-errormessage',
  'onChange',
  'onFocus',
  'onBlur',
  'onFocusChange',
  'onKeyDown',
  'onKeyUp',
  'onInput',
  'onCopy',
  'onCut',
  'onPaste',
  'onCompositionStart',
  'onCompositionEnd',
  'onCompositionUpdate',
  'onSelect',
  'onBeforeInput',
] as const;
