import type { ComponentChildren } from 'preact';
import type {
  JSX,
  RefObject,
  TargetedClipboardEvent,
  TargetedCompositionEvent,
  TargetedDragEvent,
  TargetedEvent,
  TargetedInputEvent,
  TargetedKeyboardEvent,
  TargetedMouseEvent,
} from '../preactTypes';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { useField } from '../forms/useField';
import { useLocale } from '../i18n/I18nProvider';
import { useFocus, type FocusProps } from '../interactions/useFocus';
import { isMac } from '../utils/platform';
import {
  domPointToPosition,
  getSelection,
  getSelectionDirection,
  setTokenFieldSelection,
  type TokenFieldPosition,
} from './selection';

const TOKEN_CLIPBOARD_TYPE = 'application/vnd.preact-a11y.tokens+json';

export interface TokenFieldTextSegment {
  type: 'text';
  text: string;
}

export interface TokenFieldTokenSegment<Value = unknown> {
  type: 'token';
  text: string;
  value?: Value;
}

export type TokenFieldSegment<Value = unknown> =
  | TokenFieldTextSegment
  | TokenFieldTokenSegment<Value>;

export interface TokenFieldState<Value = unknown> {
  value: readonly TokenFieldSegment<Value>[];
  setValue(
    value:
      | readonly TokenFieldSegment<Value>[]
      | ((value: readonly TokenFieldSegment<Value>[]) => readonly TokenFieldSegment<Value>[]),
  ): void;
  isComposing?: boolean;
  setComposing?(isComposing: boolean): void;
}

export interface AriaTokenFieldProps<Value = unknown> extends FocusProps {
  /** Whether the field should receive focus on mount. */
  autoFocus?: boolean;
  /** Whether to exclude the field from the sequential tab order. */
  excludeFromTabOrder?: boolean;
  id?: string;
  role?: 'textbox' | 'searchbox' | 'combobox';
  label?: ComponentChildren;
  description?: ComponentChildren;
  errorMessage?: ComponentChildren;
  allowsNewlines?: boolean;
  isReadOnly?: boolean;
  isDisabled?: boolean;
  isInvalid?: boolean;
  isRequired?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-details'?: string;
  onSubmit?: () => void;
  onKeyDown?: (event: TargetedKeyboardEvent<HTMLDivElement>) => void;
  onKeyUp?: (event: TargetedKeyboardEvent<HTMLDivElement>) => void;
  onCopy?: (event: TargetedClipboardEvent<HTMLDivElement>) => void;
  onCut?: (event: TargetedClipboardEvent<HTMLDivElement>) => void;
  onPaste?: (event: TargetedClipboardEvent<HTMLDivElement>) => void;
  onValueChange?: (value: readonly TokenFieldSegment<Value>[]) => void;
}

export interface TokenFieldAria {
  tokenFieldProps: Omit<JSX.HTMLAttributes<HTMLDivElement>, 'ref'>;
  labelProps: Omit<JSX.HTMLAttributes<HTMLElement>, 'ref'>;
  descriptionProps: Omit<JSX.HTMLAttributes<HTMLElement>, 'ref'>;
  errorMessageProps: Omit<JSX.HTMLAttributes<HTMLElement>, 'ref'>;
}

function segmentLength(segment: TokenFieldSegment): number {
  return segment.text.length;
}

function normalizeSegments<Value>(
  segments: readonly TokenFieldSegment<Value>[],
): TokenFieldSegment<Value>[] {
  const result: TokenFieldSegment<Value>[] = [];
  const appendText = (text: string) => {
    const previous = result.at(-1);
    if (previous?.type === 'text') previous.text += text;
    else result.push({ type: 'text', text });
  };
  appendText('');
  for (const segment of segments) {
    if (segment.type === 'text') appendText(segment.text);
    else {
      result.push({ ...segment });
      appendText('');
    }
  }
  return result;
}

function clampPosition<Value>(
  segments: readonly TokenFieldSegment<Value>[],
  position: TokenFieldPosition,
): TokenFieldPosition {
  const index = Math.max(0, Math.min(position.index, Math.max(0, segments.length - 1)));
  return {
    index,
    offset: Math.max(
      0,
      Math.min(position.offset, segmentLength(segments[index] ?? { type: 'text', text: '' })),
    ),
  };
}

function positionOffset<Value>(
  segments: readonly TokenFieldSegment<Value>[],
  position: TokenFieldPosition,
): number {
  const clamped = clampPosition(segments, position);
  return segments
    .slice(0, clamped.index)
    .reduce((offset, segment) => offset + segmentLength(segment), clamped.offset);
}

function offsetPosition<Value>(
  segments: readonly TokenFieldSegment<Value>[],
  offset: number,
): TokenFieldPosition {
  let remaining = Math.max(0, offset);
  for (let index = 0; index < segments.length; index++) {
    const segment = segments[index]!;
    const length = segmentLength(segment);
    // Positions after a token are normalized to the start of the following segment, so carets
    // always prefer text segments over token edges.
    if (
      segment.type === 'token' &&
      remaining === length &&
      length > 0 &&
      index < segments.length - 1
    ) {
      remaining = 0;
      continue;
    }
    if (remaining <= length) return { index, offset: remaining };
    remaining -= length;
  }
  const index = Math.max(0, segments.length - 1);
  return { index, offset: segmentLength(segments[index] ?? { type: 'text', text: '' }) };
}

function replaceRange<Value>(
  value: readonly TokenFieldSegment<Value>[],
  startPosition: TokenFieldPosition,
  endPosition: TokenFieldPosition,
  insert: readonly TokenFieldSegment<Value>[],
): { value: TokenFieldSegment<Value>[]; caretOffset: number } {
  const segments = normalizeSegments(value);
  const start = clampPosition(segments, startPosition);
  const end = clampPosition(segments, endPosition);
  const before: TokenFieldSegment<Value>[] = segments.slice(0, start.index);
  const after: TokenFieldSegment<Value>[] = segments.slice(end.index + 1);
  const startSegment = segments[start.index];
  const endSegment = segments[end.index];
  if (startSegment) {
    if (startSegment.type === 'text')
      before.push({ type: 'text', text: startSegment.text.slice(0, start.offset) });
    else if (start.offset >= startSegment.text.length) before.push(startSegment);
  }
  if (endSegment) {
    if (endSegment.type === 'text')
      after.unshift({ type: 'text', text: endSegment.text.slice(end.offset) });
    else if (end.offset <= 0) after.unshift(endSegment);
  }
  const next = normalizeSegments([...before, ...insert, ...after]);
  return {
    value: next,
    caretOffset:
      positionOffset(segments, start) +
      insert.reduce((sum, segment) => sum + segment.text.length, 0),
  };
}

function sliceRange<Value>(
  value: readonly TokenFieldSegment<Value>[],
  start: TokenFieldPosition,
  end: TokenFieldPosition,
) {
  const segments = normalizeSegments(value);
  const from = clampPosition(segments, start);
  const to = clampPosition(segments, end);
  const result = segments.slice(from.index, to.index + 1).map((segment) => ({ ...segment }));
  const first = result[0];
  const last = result.at(-1);
  if (first?.type === 'text') first.text = first.text.slice(from.offset);
  else if (first && from.offset >= first.text.length) result.shift();
  const adjustedLast = result.at(-1);
  if (adjustedLast?.type === 'text') {
    adjustedLast.text = adjustedLast.text.slice(
      0,
      from.index === to.index ? to.offset - from.offset : to.offset,
    );
  } else if (last && to.offset <= 0) result.pop();
  return normalizeSegments(result);
}

type Direction = 1 | -1;

/**
 * Finds the next or previous caret boundary using a segmenter. Tokens are atomic, and word
 * segmentation skips whitespace and punctuation like native word deletion. Adapted from
 * React Stately's TokenFieldValue.
 */
function findBoundary<Value>(
  segments: readonly TokenFieldSegment<Value>[],
  position: TokenFieldPosition,
  segmenter: Intl.Segmenter,
  direction: Direction,
): TokenFieldPosition | null {
  const current = clampPosition(segments, position);
  for (let i = current.index; i >= 0 && i < segments.length; i += direction) {
    const segment = segments[i]!;
    if (segment.type === 'token') {
      if (
        i !== current.index ||
        (direction === -1 ? current.offset > 0 : current.offset < segment.text.length)
      ) {
        const index = i + direction;
        if (index < 0) return { index: 0, offset: 0 };
        if (index >= segments.length) return { index: i, offset: segment.text.length };
        return {
          index,
          offset: direction === -1 ? segmentLength(segments[index]!) : 0,
        };
      }
      continue;
    }
    let offset = i === current.index ? current.offset : direction === -1 ? segment.text.length : 0;
    if (direction === -1) offset--;
    if (offset < 0 || offset >= segment.text.length) continue;
    const parts = segmenter.segment(segment.text);
    let part = parts.containing(offset);
    while (part && part.isWordLike === false) {
      offset += direction;
      part = parts.containing(offset);
    }
    if (part) {
      return {
        index: i,
        offset: direction === -1 ? part.index : part.index + part.segment.length,
      };
    }
  }
  return null;
}

/** Finds the start or end of the line containing a position. */
function findLineBoundary<Value>(
  segments: readonly TokenFieldSegment<Value>[],
  position: TokenFieldPosition,
  direction: Direction,
): TokenFieldPosition {
  const current = clampPosition(segments, position);
  for (let i = current.index; i >= 0 && i < segments.length; i += direction) {
    const segment = segments[i]!;
    if (segment.type !== 'text') continue;
    if (direction === -1) {
      const from = i === current.index ? current.offset - 1 : segment.text.length - 1;
      const found = from < 0 ? -1 : segment.text.lastIndexOf('\n', from);
      if (found >= 0) return { index: i, offset: found + 1 };
    } else {
      const found = segment.text.indexOf('\n', i === current.index ? current.offset : 0);
      if (found >= 0) return { index: i, offset: found };
    }
  }
  if (direction === -1) return { index: 0, offset: 0 };
  const last = Math.max(0, segments.length - 1);
  return { index: last, offset: segmentLength(segments[last] ?? { type: 'text', text: '' }) };
}

function samePosition(a: TokenFieldPosition, b: TokenFieldPosition) {
  return a.index === b.index && a.offset === b.offset;
}

function parseTransferredSegments<Value>(data: string): TokenFieldSegment<Value>[] | null {
  try {
    const parsed = JSON.parse(data) as unknown;
    if (
      !Array.isArray(parsed) ||
      !parsed.every(
        (segment) =>
          typeof segment === 'object' &&
          segment !== null &&
          'type' in segment &&
          (segment.type === 'text' || segment.type === 'token') &&
          'text' in segment &&
          typeof segment.text === 'string',
      )
    ) {
      return null;
    }
    return parsed as TokenFieldSegment<Value>[];
  } catch {
    return null;
  }
}

function isTokenElement(node: Node): node is HTMLElement {
  return node instanceof HTMLElement && node.hasAttribute('data-preact-a11y-token');
}

function segmentsFromDOM<Value>(root: HTMLElement, previous: readonly TokenFieldSegment<Value>[]) {
  // Match token elements to previous token segments by order rather than child index, since the
  // browser may split or merge text nodes while composing.
  const previousTokens = previous.filter(
    (segment): segment is TokenFieldTokenSegment<Value> => segment.type === 'token',
  );
  let tokenIndex = 0;
  return normalizeSegments(
    [...root.childNodes].map<TokenFieldSegment<Value>>((node) => {
      if (isTokenElement(node)) {
        const oldToken = previousTokens[tokenIndex++];
        return { type: 'token', text: node.textContent ?? '', value: oldToken?.value };
      }
      return {
        type: 'text',
        text: node instanceof HTMLBRElement ? '\n' : (node.textContent ?? ''),
      };
    }),
  );
}

/** Absolute text offset of the DOM caret inside the root, counting token text. */
function domCaretOffset(root: HTMLElement): number | null {
  const selection = root.ownerDocument.defaultView?.getSelection();
  if (!selection?.focusNode || !root.contains(selection.focusNode)) return null;
  const range = root.ownerDocument.createRange();
  range.selectNodeContents(root);
  try {
    range.setEnd(selection.focusNode, selection.focusOffset);
  } catch {
    return null;
  }
  return range.toString().length;
}

// Tracks DOM mutations made by the browser during IME composition so they can be reverted before
// Preact re-renders the composed value (composition events are not cancelable).
function trackMutations(element: Element): () => void {
  if (typeof MutationObserver === 'undefined') return () => {};
  const mutations: MutationRecord[] = [];
  const observer = new MutationObserver((records) => mutations.push(...records));
  observer.observe(element, {
    childList: true,
    subtree: true,
    characterData: true,
    characterDataOldValue: true,
  });
  return () => {
    mutations.push(...observer.takeRecords());
    observer.disconnect();
    for (let index = mutations.length - 1; index >= 0; index--) {
      const record = mutations[index]!;
      if (record.type === 'childList') {
        for (const node of record.addedNodes) {
          if (node.parentNode === record.target) record.target.removeChild(node);
        }
        for (const node of record.removedNodes) {
          const next = record.nextSibling?.parentNode === record.target ? record.nextSibling : null;
          record.target.insertBefore(node, next);
        }
      } else if (record.type === 'characterData') {
        record.target.nodeValue = record.oldValue;
      }
    }
  };
}

interface HistoryEntry<Value> {
  value: TokenFieldSegment<Value>[];
  /** Absolute selection offsets to restore with this entry. */
  selection: [number, number];
}

/** Provides contenteditable token-field semantics over a consumer-owned segment array. */
export function useTokenField<Value = unknown>(
  props: AriaTokenFieldProps<Value>,
  state: TokenFieldState<Value>,
  ref: RefObject<HTMLDivElement>,
): TokenFieldAria {
  const { fieldProps, labelProps, descriptionProps, errorMessageProps } = useField(props);
  const { focusProps } = useFocus(props);
  const { locale, direction } = useLocale();
  const graphemes = useMemo(
    () => new Intl.Segmenter(locale, { granularity: 'grapheme' }),
    [locale],
  );
  const words = useMemo(() => new Intl.Segmenter(locale, { granularity: 'word' }), [locale]);
  const isEditable = !props.isDisabled && !props.isReadOnly;

  const internal = useRef({
    latest: normalizeSegments(state.value),
    rendered: state.value,
    composing: false,
    stopTracking: null as (() => void) | null,
    past: [] as HistoryEntry<Value>[],
    future: [] as HistoryEntry<Value>[],
    coalescing: false,
    lastCaret: null as number | null,
    caret: 0,
    dropOffset: null as number | null,
    transferred: null as TokenFieldSegment<Value>[] | null,
  }).current;
  // Track the controlled value; external changes replace any pending local value.
  if (internal.rendered !== state.value) {
    internal.rendered = state.value;
    internal.latest = normalizeSegments(state.value);
  }

  useEffect(() => {
    if (props.autoFocus && !props.isDisabled) ref.current?.focus();
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- focus on mount only
  }, []);
  useEffect(
    () => () => {
      internal.stopTracking?.();
      internal.stopTracking = null;
    },
    [],
  );

  // End undo coalescing when the user moves the caret.
  useEffect(() => {
    const document = ref.current?.ownerDocument;
    if (!document) return;
    const onSelectionChange = () => {
      const root = ref.current;
      if (!root || internal.composing) return;
      const caret = domCaretOffset(root);
      if (caret == null) return;
      if (caret !== internal.lastCaret) internal.coalescing = false;
      internal.lastCaret = null;
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, [ref]);

  /** Converts a DOM (rendered) position into a position within the normalized value. */
  function toNormalized(position: TokenFieldPosition): TokenFieldPosition {
    return offsetPosition(internal.latest, positionOffset(state.value, position));
  }

  /** Converts a normalized position into a DOM (rendered) position. */
  function toRendered(position: TokenFieldPosition): TokenFieldPosition {
    return offsetPosition(state.value, positionOffset(internal.latest, position));
  }

  function selection(): readonly [TokenFieldPosition, TokenFieldPosition] {
    const root = ref.current;
    const domSelection = root ? getSelection(root) : null;
    if (!domSelection) {
      const position = offsetPosition(internal.latest, Number.POSITIVE_INFINITY);
      return [position, position];
    }
    return [toNormalized(domSelection[0]), toNormalized(domSelection[1])];
  }

  function placeSelection(anchorOffset: number, focusOffset = anchorOffset) {
    queueMicrotask(() => {
      const root = ref.current;
      if (!root || root.ownerDocument.activeElement !== root) return;
      // Preact flushes the committed value before this microtask, so the DOM matches `latest`.
      const anchor = offsetPosition(internal.latest, anchorOffset);
      const focus = offsetPosition(internal.latest, focusOffset);
      internal.lastCaret = focusOffset;
      setTokenFieldSelection(root, anchor, focus, true);
    });
  }

  function commit(next: TokenFieldSegment<Value>[], caret: number) {
    internal.latest = next;
    internal.caret = caret;
    state.setValue(next);
    props.onValueChange?.(next);
  }

  function update(
    start: TokenFieldPosition,
    end: TokenFieldPosition,
    insert: readonly TokenFieldSegment<Value>[],
    coalesce = false,
  ) {
    const previous = internal.latest;
    const startOffset = positionOffset(previous, start);
    const endOffset = positionOffset(previous, end);
    const change = replaceRange(previous, start, end, insert);
    if (!(coalesce && internal.coalescing && internal.past.length)) {
      internal.past.push({ value: previous, selection: [startOffset, endOffset] });
    }
    internal.future = [];
    internal.coalescing = coalesce;
    commit(change.value, change.caretOffset);
    placeSelection(change.caretOffset);
  }

  function undo() {
    const entry = internal.past.pop();
    if (!entry) return;
    internal.future.push({ value: internal.latest, selection: [internal.caret, internal.caret] });
    internal.coalescing = false;
    commit(entry.value, entry.selection[1]);
    placeSelection(entry.selection[0], entry.selection[1]);
  }

  function redo() {
    const entry = internal.future.pop();
    if (!entry) return;
    internal.past.push({ value: internal.latest, selection: [internal.caret, internal.caret] });
    internal.coalescing = false;
    commit(entry.value, entry.selection[1]);
    placeSelection(entry.selection[1]);
  }

  function startComposition() {
    if (!internal.composing && ref.current) internal.stopTracking = trackMutations(ref.current);
    internal.composing = true;
    state.setComposing?.(true);
  }

  function stopComposition() {
    const root = ref.current;
    if (!internal.composing) return;
    internal.composing = false;
    let next: TokenFieldSegment<Value>[] | null = null;
    let caret: number | null = null;
    if (root) {
      next = segmentsFromDOM(root, internal.latest);
      caret = domCaretOffset(root);
    }
    // Revert the browser's DOM edits so Preact's virtual DOM matches before re-rendering.
    internal.stopTracking?.();
    internal.stopTracking = null;
    state.setComposing?.(false);
    if (!next) return;
    const previous = internal.latest;
    if (
      next.length !== previous.length ||
      next.some((segment, index) => segment.text !== previous[index]?.text)
    ) {
      internal.past.push({ value: previous, selection: [caret ?? 0, caret ?? 0] });
      internal.future = [];
      internal.coalescing = false;
      commit(next, caret ?? 0);
      if (caret != null) placeSelection(caret);
    }
  }

  function transferSegments(dataTransfer: DataTransfer | null | undefined, fallback: string) {
    let segments: TokenFieldSegment<Value>[] | null = null;
    if (internal.transferred) {
      segments = internal.transferred;
      internal.transferred = null;
    } else if (dataTransfer) {
      const custom = dataTransfer.getData(TOKEN_CLIPBOARD_TYPE);
      segments = custom ? parseTransferredSegments<Value>(custom) : null;
      if (!segments && Array.from(dataTransfer.types ?? []).includes('text/plain')) {
        segments = [{ type: 'text', text: dataTransfer.getData('text/plain') }];
      }
    }
    segments ??= [{ type: 'text', text: fallback }];
    if (!props.allowsNewlines) {
      segments = segments.map((segment) => ({
        ...segment,
        text: segment.text.replace(/[\r\n]+/g, ' '),
      }));
    }
    return segments;
  }

  function writeTransfer(dataTransfer: DataTransfer) {
    const [start, end] = selection();
    const selected = sliceRange(internal.latest, start, end);
    dataTransfer.setData(TOKEN_CLIPBOARD_TYPE, JSON.stringify(selected));
    dataTransfer.setData('text/plain', selected.map((segment) => segment.text).join(''));
    return [start, end] as const;
  }

  function writeClipboard(event: TargetedClipboardEvent<HTMLDivElement>, cut: boolean) {
    if (!event.clipboardData) return;
    event.preventDefault();
    const [start, end] = writeTransfer(event.clipboardData);
    if (cut && isEditable) update(start, end, []);
  }

  /** Moves or extends the caret programmatically. Returns whether the key was handled. */
  function moveCaret(
    getTarget: (focus: TokenFieldPosition) => TokenFieldPosition | null,
    extend: boolean,
    onlyAcrossTokens: boolean,
  ): boolean {
    const root = ref.current;
    if (!root) return false;
    const directional = getSelectionDirection(root);
    if (!directional) return false;
    const anchor = toNormalized(directional.anchor);
    const focus = toNormalized(directional.focus);
    // A plain arrow press with a selection collapses it; the browser handles that natively.
    if (!extend && !samePosition(anchor, focus) && onlyAcrossTokens) return false;
    const target = getTarget(focus);
    if (!target) return false;
    // Let the browser move within text natively so bidirectional text keeps visual order.
    if (onlyAcrossTokens && target.index === focus.index) return false;
    const values = internal.latest;
    const focusOffset = positionOffset(values, target);
    const anchorOffset = extend ? positionOffset(values, anchor) : focusOffset;
    internal.lastCaret = focusOffset;
    setTokenFieldSelection(
      root,
      toRendered(offsetPosition(values, anchorOffset)),
      toRendered(offsetPosition(values, focusOffset)),
      true,
    );
    return true;
  }

  function handleShortcut(event: TargetedKeyboardEvent<HTMLDivElement>): boolean {
    const mac = isMac();
    const primary = mac ? event.metaKey : event.ctrlKey;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (primary && !event.altKey && key === 'z') {
      if (internal.composing) return false;
      if (event.shiftKey && mac) redo();
      else if (!event.shiftKey) undo();
      else return false;
      return true;
    }
    if (!mac && event.ctrlKey && !event.shiftKey && !event.altKey && key === 'y') {
      if (internal.composing) return false;
      redo();
      return true;
    }

    const extend = event.shiftKey;
    const values = internal.latest;
    const lineStart = () =>
      moveCaret((focus) => findLineBoundary(values, focus, -1), extend, false);
    const lineEnd = () => moveCaret((focus) => findLineBoundary(values, focus, 1), extend, false);

    if (mac && event.ctrlKey && !event.metaKey && !event.altKey) {
      if (key === 'a') return lineStart();
      if (key === 'e') return lineEnd();
      if (key === 'f')
        return moveCaret((focus) => findBoundary(values, focus, graphemes, 1), extend, true);
      if (key === 'b')
        return moveCaret((focus) => findBoundary(values, focus, graphemes, -1), extend, true);
    }

    if (event.key === 'Home' && !event.altKey && !event.metaKey && !event.ctrlKey)
      return lineStart();
    if (event.key === 'End' && !event.altKey && !event.metaKey && !event.ctrlKey) return lineEnd();

    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const forward = (event.key === 'ArrowRight') === (direction !== 'rtl');
      if (mac && event.metaKey && !event.altKey && !event.ctrlKey) {
        return forward ? lineEnd() : lineStart();
      }
      const wordModifier = mac ? event.altKey : event.ctrlKey;
      const otherModifier = mac ? event.metaKey || event.ctrlKey : event.metaKey || event.altKey;
      if (otherModifier) return false;
      const segmenter = wordModifier ? words : graphemes;
      return moveCaret(
        (focus) => findBoundary(values, focus, segmenter, forward ? 1 : -1),
        extend,
        true,
      );
    }
    return false;
  }

  function deleteFrom(
    position: TokenFieldPosition,
    target: TokenFieldPosition | null,
    towards: Direction,
  ) {
    if (!target || samePosition(position, target)) return;
    if (towards === -1) update(target, position, [], true);
    else update(position, target, [], true);
  }

  const tabIndex = props.isDisabled ? undefined : props.excludeFromTabOrder ? -1 : 0;

  const tokenFieldProps: Omit<JSX.HTMLAttributes<HTMLDivElement>, 'ref'> = {
    ...fieldProps,
    ...(focusProps as Pick<JSX.HTMLAttributes<HTMLDivElement>, 'onBlur' | 'onFocus'>),
    role: props.role ?? ('textbox' as const),
    tabIndex,
    contentEditable: isEditable,
    'aria-multiline': props.allowsNewlines ?? false,
    'aria-readonly': props.isReadOnly || undefined,
    'aria-disabled': props.isDisabled || undefined,
    'aria-details': props['aria-details'],
    spellcheck: true,
    style: { whiteSpace: 'pre-wrap' },
    onBeforeInput(event: TargetedEvent<HTMLDivElement, Event>) {
      const inputEvent = event as TargetedInputEvent<HTMLDivElement>;
      if (!isEditable) {
        inputEvent.preventDefault();
        return;
      }
      // Android sometimes skips compositionend before a regular input event.
      if (internal.composing && !inputEvent.isComposing) stopComposition();
      // Composition input cannot be canceled; it is reconciled at compositionend.
      if (inputEvent.isComposing || inputEvent.inputType.endsWith('CompositionText')) return;

      const [start, end] = selection();
      const collapsed = samePosition(start, end);
      inputEvent.preventDefault();
      switch (inputEvent.inputType) {
        case 'insertText':
        case 'insertReplacementText':
        case 'insertFromPaste':
        case 'insertFromYank':
        case 'insertFromDrop': {
          const segments = transferSegments(inputEvent.dataTransfer, inputEvent.data ?? '');
          let from = start;
          let to = end;
          if (inputEvent.inputType === 'insertFromDrop' && internal.dropOffset != null) {
            from = to = offsetPosition(internal.latest, internal.dropOffset);
            internal.dropOffset = null;
          }
          update(from, to, segments, inputEvent.inputType === 'insertText');
          break;
        }
        case 'insertParagraph':
          if (props.onSubmit) {
            props.onSubmit();
            break;
          }
        // falls through
        case 'insertLineBreak':
          if (props.allowsNewlines) update(start, end, [{ type: 'text', text: '\n' }]);
          break;
        case 'historyUndo':
          undo();
          break;
        case 'historyRedo':
          redo();
          break;
        case 'deleteByDrag': {
          const startOffset = positionOffset(internal.latest, start);
          const endOffset = positionOffset(internal.latest, end);
          if (internal.dropOffset != null && internal.dropOffset >= endOffset) {
            internal.dropOffset -= endOffset - startOffset;
          } else if (internal.dropOffset != null && internal.dropOffset > startOffset) {
            internal.dropOffset = startOffset;
          }
          update(start, end, []);
          break;
        }
        default: {
          if (!inputEvent.inputType.startsWith('delete')) break;
          if (!collapsed) {
            update(start, end, [], false);
            break;
          }
          const values = internal.latest;
          switch (inputEvent.inputType) {
            case 'deleteContentBackward':
              deleteFrom(start, findBoundary(values, start, graphemes, -1), -1);
              break;
            case 'deleteContentForward':
              deleteFrom(start, findBoundary(values, start, graphemes, 1), 1);
              break;
            case 'deleteWordBackward':
              deleteFrom(start, findBoundary(values, start, words, -1), -1);
              break;
            case 'deleteWordForward':
              deleteFrom(start, findBoundary(values, start, words, 1), 1);
              break;
            case 'deleteSoftLineBackward':
            case 'deleteHardLineBackward':
              deleteFrom(start, findLineBoundary(values, start, -1), -1);
              break;
            case 'deleteSoftLineForward':
            case 'deleteHardLineForward':
              deleteFrom(start, findLineBoundary(values, start, 1), 1);
              break;
          }
        }
      }
    },
    // Lowercase so Preact 10 binds `compositionstart`; no browser exposes `oncompositionstart`.
    oncompositionstart(_event: TargetedCompositionEvent<HTMLDivElement>) {
      startComposition();
    },
    oncompositionend(_event: TargetedCompositionEvent<HTMLDivElement>) {
      stopComposition();
    },
    onKeyDown(event: TargetedKeyboardEvent<HTMLDivElement>) {
      if (props.isDisabled) return;
      props.onKeyDown?.(event);
      if (event.defaultPrevented || !isEditable || event.isComposing) return;
      if (event.key === 'Enter' && !props.allowsNewlines) {
        if (props.onSubmit) {
          event.preventDefault();
          props.onSubmit();
        }
        return;
      }
      if (handleShortcut(event)) event.preventDefault();
    },
    onKeyUp: props.isDisabled ? undefined : props.onKeyUp,
    onMouseDown(event: TargetedMouseEvent<HTMLDivElement>) {
      // Browsers inconsistently include tokens in triple-click selection; select the whole line.
      if (event.detail !== 3 || !ref.current) return;
      const [start, end] = selection();
      const values = internal.latest;
      event.preventDefault();
      setTokenFieldSelection(
        ref.current,
        toRendered(findLineBoundary(values, start, -1)),
        toRendered(findLineBoundary(values, end, 1)),
        true,
      );
    },
    onCopy(event: TargetedClipboardEvent<HTMLDivElement>) {
      props.onCopy?.(event);
      if (!event.defaultPrevented) writeClipboard(event, false);
    },
    onCut(event: TargetedClipboardEvent<HTMLDivElement>) {
      props.onCut?.(event);
      if (!event.defaultPrevented) writeClipboard(event, true);
    },
    onPaste(event: TargetedClipboardEvent<HTMLDivElement>) {
      props.onPaste?.(event);
      if (event.defaultPrevented || !isEditable || !event.clipboardData) return;
      event.preventDefault();
      const [start, end] = selection();
      update(start, end, transferSegments(event.clipboardData, ''));
    },
    onDragStart(event: TargetedDragEvent<HTMLDivElement>) {
      if (event.dataTransfer) writeTransfer(event.dataTransfer);
    },
    onDrop(event: TargetedDragEvent<HTMLDivElement>) {
      const root = ref.current;
      if (!root) return;
      const document = root.ownerDocument as Document & {
        caretPositionFromPoint?: (
          x: number,
          y: number,
        ) => { offsetNode: Node; offset: number } | null;
        caretRangeFromPoint?: (x: number, y: number) => Range | null;
      };
      let point: [Node, number] | null = null;
      if (typeof document.caretPositionFromPoint === 'function') {
        const position = document.caretPositionFromPoint(event.clientX, event.clientY);
        if (position) point = [position.offsetNode, position.offset];
      } else if (typeof document.caretRangeFromPoint === 'function') {
        const range = document.caretRangeFromPoint(event.clientX, event.clientY);
        if (range) point = [range.startContainer, range.startOffset];
      }
      if (point && root.contains(point[0])) {
        internal.dropOffset = positionOffset(
          internal.latest,
          toNormalized(domPointToPosition(root, point[0], point[1])),
        );
      }
      const custom = event.dataTransfer?.getData(TOKEN_CLIPBOARD_TYPE);
      if (custom) internal.transferred = parseTransferredSegments<Value>(custom);
    },
  };

  return {
    tokenFieldProps,
    labelProps: {
      id: labelProps.id,
      onClick() {
        if (!props.isDisabled) ref.current?.focus();
      },
    },
    descriptionProps,
    errorMessageProps,
  };
}
