import { act, fireEvent, render, screen } from '@testing-library/preact';
import { useRef, useState } from 'preact/hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  I18nProvider,
  getSelection,
  setTokenFieldSelection,
  useToken,
  useTokenField,
  type AriaTokenFieldProps,
  type TokenFieldPosition,
  type TokenFieldSegment,
} from '../src';

const TOKENS = 'application/vnd.preact-a11y.tokens+json';

class TestDataTransfer {
  private data = new Map<string, string>();
  dropEffect = 'none';
  effectAllowed = 'all';
  getData(type: string) {
    return this.data.get(type) ?? '';
  }
  setData(type: string, value: string) {
    this.data.set(type, value);
  }
  get types() {
    return [...this.data.keys()];
  }
}

function Token({ label }: { label: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const token = useToken({}, null, ref);
  return (
    <span {...token.tokenProps} data-selected={token.isSelected || undefined} ref={ref}>
      {label}
    </span>
  );
}

const defaultValue: TokenFieldSegment<string>[] = [
  { type: 'text', text: 'Hi ' },
  { type: 'token', text: 'Preact', value: 'preact' },
  { type: 'text', text: ' docs' },
];

let latestValue: readonly TokenFieldSegment<string>[] = [];

function Probe({
  initialValue = defaultValue,
  ...props
}: Partial<AriaTokenFieldProps<string>> & { initialValue?: TokenFieldSegment<string>[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState<readonly TokenFieldSegment<string>[]>(initialValue);
  const [isComposing, setComposing] = useState(false);
  latestValue = value;
  const field = useTokenField<string>(
    { label: 'Topics', ...props },
    { value, setValue, isComposing, setComposing },
    ref,
  );
  return (
    <>
      <span {...field.labelProps}>Topics</span>
      <div {...field.tokenFieldProps} data-composing={isComposing || undefined} ref={ref}>
        {value.map((segment, index) =>
          segment.type === 'token' ? (
            <Token key={`token-${index}`} label={segment.text} />
          ) : (
            <span data-preact-a11y-text key={`text-${index}`}>
              {segment.text}
            </span>
          ),
        )}
      </div>
      <span {...field.descriptionProps}>Pick topics</span>
      <span {...field.errorMessageProps}>Required</span>
      <output data-types={value.map((segment) => segment.type).join(',')}>
        {value.map((segment) => segment.text).join('')}
      </output>
    </>
  );
}

function setup(props: Parameters<typeof Probe>[0] = {}) {
  const result = render(<Probe {...props} />);
  const field = screen.getByRole(props.role ?? 'textbox');
  return { ...result, field, output: screen.getByRole('status') };
}

function caret(field: HTMLElement, position: TokenFieldPosition, end = position) {
  setTokenFieldSelection(field, position, end);
}

function beforeInput(
  element: Element,
  inputType: string,
  init: { data?: string | null; dataTransfer?: TestDataTransfer; isComposing?: boolean } = {},
) {
  const event = new InputEvent('beforeinput', {
    bubbles: true,
    cancelable: true,
    data: init.data ?? null,
    inputType,
    isComposing: init.isComposing ?? false,
  });
  if (init.dataTransfer) Object.defineProperty(event, 'dataTransfer', { value: init.dataTransfer });
  act(() => {
    element.dispatchEvent(event);
  });
  return event;
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

function text(value: readonly TokenFieldSegment[]) {
  return value.map((segment) => segment.text).join('');
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('token field caret movement', () => {
  it('skips over a token with ArrowRight and ArrowLeft', () => {
    const { field } = setup();
    field.focus();
    caret(field, { index: 0, offset: 3 });
    fireEvent.keyDown(field, { key: 'ArrowRight' });
    expect(getSelection(field)).toEqual([
      { index: 2, offset: 0 },
      { index: 2, offset: 0 },
    ]);
    fireEvent.keyDown(field, { key: 'ArrowLeft' });
    expect(getSelection(field)).toEqual([
      { index: 0, offset: 3 },
      { index: 0, offset: 3 },
    ]);
  });

  it('leaves in-text arrow movement to the browser', () => {
    const { field } = setup();
    field.focus();
    caret(field, { index: 0, offset: 1 });
    const event = new KeyboardEvent('keydown', {
      key: 'ArrowRight',
      bubbles: true,
      cancelable: true,
    });
    field.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it('navigates between adjacent tokens without stopping inside them', () => {
    const { field } = setup({
      initialValue: [
        { type: 'token', text: 'One' },
        { type: 'token', text: 'Two' },
      ],
    });
    field.focus();
    caret(field, { index: 0, offset: 0 });
    fireEvent.keyDown(field, { key: 'ArrowRight' });
    let selection = window.getSelection()!;
    expect(selection.focusNode).toBe(field);
    expect(selection.focusOffset).toBe(1);
    fireEvent.keyDown(field, { key: 'ArrowRight' });
    selection = window.getSelection()!;
    expect(selection.focusOffset).toBe(2);
    fireEvent.keyDown(field, { key: 'ArrowLeft' });
    fireEvent.keyDown(field, { key: 'ArrowLeft' });
    expect(window.getSelection()!.focusOffset).toBe(0);
  });

  it('moves to line boundaries with Home and End', () => {
    const { field } = setup();
    field.focus();
    caret(field, { index: 2, offset: 2 });
    fireEvent.keyDown(field, { key: 'Home' });
    expect(getSelection(field)![0]).toEqual({ index: 0, offset: 0 });
    fireEvent.keyDown(field, { key: 'End' });
    expect(getSelection(field)![0]).toEqual({ index: 2, offset: 5 });
  });

  it('uses hard line breaks as Home and End boundaries in multiline fields', () => {
    const { field } = setup({
      allowsNewlines: true,
      initialValue: [
        { type: 'text', text: 'one\ntw' },
        { type: 'token', text: 'T' },
        { type: 'text', text: 'o\nthree' },
      ],
    });
    field.focus();
    caret(field, { index: 2, offset: 1 });
    fireEvent.keyDown(field, { key: 'Home' });
    expect(getSelection(field)![0]).toEqual({ index: 0, offset: 4 });
    fireEvent.keyDown(field, { key: 'End' });
    expect(getSelection(field)![0]).toEqual({ index: 2, offset: 1 });
  });

  it('extends the selection across a token with Shift+Arrow and marks it selected', async () => {
    const { field } = setup();
    field.focus();
    caret(field, { index: 0, offset: 3 });
    fireEvent.keyDown(field, { key: 'ArrowRight', shiftKey: true });
    const selection = window.getSelection()!;
    expect(selection.isCollapsed).toBe(false);
    expect(getSelection(field)).toEqual([
      { index: 0, offset: 3 },
      { index: 2, offset: 0 },
    ]);
    await flush();
    expect(field.querySelector('[data-preact-a11y-token]')).toHaveAttribute('data-selected');
  });

  it('moves by word across tokens with the word modifier', () => {
    const { field } = setup();
    field.focus();
    caret(field, { index: 2, offset: 0 });
    fireEvent.keyDown(field, { key: 'ArrowLeft', ctrlKey: true });
    expect(getSelection(field)![0]).toEqual({ index: 0, offset: 3 });
  });

  it('moves in the visual direction in RTL locales', () => {
    render(
      <I18nProvider locale="he-IL">
        <Probe />
      </I18nProvider>,
    );
    const field = screen.getByRole('textbox');
    field.focus();
    caret(field, { index: 0, offset: 3 });
    fireEvent.keyDown(field, { key: 'ArrowLeft' });
    expect(getSelection(field)![0]).toEqual({ index: 2, offset: 0 });
    fireEvent.keyDown(field, { key: 'ArrowRight' });
    expect(getSelection(field)![0]).toEqual({ index: 0, offset: 3 });
  });

  it('supports macOS Control shortcuts and Meta line navigation', () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
    const { field } = setup();
    field.focus();
    caret(field, { index: 0, offset: 3 });
    fireEvent.keyDown(field, { key: 'f', ctrlKey: true });
    expect(getSelection(field)![0]).toEqual({ index: 2, offset: 0 });
    fireEvent.keyDown(field, { key: 'b', ctrlKey: true });
    expect(getSelection(field)![0]).toEqual({ index: 0, offset: 3 });
    fireEvent.keyDown(field, { key: 'e', ctrlKey: true });
    expect(getSelection(field)![0]).toEqual({ index: 2, offset: 5 });
    fireEvent.keyDown(field, { key: 'a', ctrlKey: true });
    expect(getSelection(field)![0]).toEqual({ index: 0, offset: 0 });
    fireEvent.keyDown(field, { key: 'ArrowRight', metaKey: true });
    expect(getSelection(field)![0]).toEqual({ index: 2, offset: 5 });
    // Word navigation uses Alt on macOS.
    caret(field, { index: 2, offset: 0 });
    fireEvent.keyDown(field, { key: 'ArrowLeft', altKey: true });
    expect(getSelection(field)![0]).toEqual({ index: 0, offset: 3 });
  });

  it('selects the whole line including tokens on triple click', () => {
    const { field } = setup();
    field.focus();
    caret(field, { index: 0, offset: 1 });
    fireEvent.mouseDown(field, { detail: 3 });
    expect(getSelection(field)).toEqual([
      { index: 0, offset: 0 },
      { index: 2, offset: 5 },
    ]);
  });
});

describe('token field deletion', () => {
  it('deletes a full emoji grapheme with Backspace and Delete', async () => {
    const { field, output } = setup({ initialValue: [{ type: 'text', text: 'a👍🏽b👍🏽' }] });
    field.focus();
    caret(field, { index: 0, offset: 5 });
    beforeInput(field, 'deleteContentBackward');
    expect(output).toHaveTextContent(/^ab👍🏽$/);
    await flush();
    caret(field, { index: 0, offset: 2 });
    beforeInput(field, 'deleteContentForward');
    expect(output).toHaveTextContent(/^ab$/);
  });

  it('deletes the token with Delete at the boundary before it', () => {
    const { field, output } = setup();
    field.focus();
    caret(field, { index: 0, offset: 3 });
    beforeInput(field, 'deleteContentForward');
    expect(output).toHaveAttribute('data-types', 'text');
    expect(output).toHaveTextContent('Hi docs');
  });

  it('deletes the next adjacent token with Delete between tokens', () => {
    const { field, output } = setup({
      initialValue: [
        { type: 'token', text: 'One' },
        { type: 'token', text: 'Two' },
      ],
    });
    field.focus();
    window.getSelection()!.collapse(field, 1);
    beforeInput(field, 'deleteContentForward');
    expect(output).toHaveTextContent(/^One$/);
    expect(latestValue.filter((segment) => segment.type === 'token')).toHaveLength(1);
  });

  it('maps DOM positions in unnormalized values before deleting', () => {
    const { field, output } = setup({
      initialValue: [
        { type: 'token', text: 'Lead', value: 'lead' },
        { type: 'text', text: ' tail' },
      ],
    });
    field.focus();
    caret(field, { index: 1, offset: 0 });
    beforeInput(field, 'deleteContentBackward');
    expect(output).toHaveTextContent(/^tail$/);
    expect(output).toHaveAttribute('data-types', 'text');
  });

  it('deletes by word, skipping whitespace like native editors', async () => {
    const { field, output } = setup({
      initialValue: [{ type: 'text', text: 'Hello brave world' }],
    });
    field.focus();
    caret(field, { index: 0, offset: 17 });
    beforeInput(field, 'deleteWordBackward');
    expect(text(latestValue)).toBe('Hello brave ');
    await flush();
    caret(field, { index: 0, offset: 0 });
    beforeInput(field, 'deleteWordForward');
    expect(text(latestValue)).toBe(' brave ');
    expect(output).toBeInTheDocument();
  });

  it('deletes a token as a whole word', () => {
    const { field, output } = setup();
    field.focus();
    caret(field, { index: 2, offset: 0 });
    beforeInput(field, 'deleteWordBackward');
    expect(output).toHaveTextContent('Hi docs');
    expect(output).toHaveAttribute('data-types', 'text');
  });

  it('deletes to line boundaries', async () => {
    const { field, output } = setup({
      allowsNewlines: true,
      initialValue: [{ type: 'text', text: 'one\ntwo three' }],
    });
    field.focus();
    caret(field, { index: 0, offset: 13 });
    beforeInput(field, 'deleteSoftLineBackward');
    expect(text(latestValue)).toBe('one\n');
    await flush();
    caret(field, { index: 0, offset: 0 });
    beforeInput(field, 'deleteHardLineForward');
    expect(text(latestValue)).toBe('\n');
    expect(output).toBeInTheDocument();
  });

  it('deletes a selection spanning text and tokens with any delete input type', () => {
    const { field, output } = setup();
    field.focus();
    caret(field, { index: 0, offset: 1 }, { index: 2, offset: 2 });
    beforeInput(field, 'deleteWordForward');
    expect(output).toHaveTextContent(/^Hocs$/);
    expect(output).toHaveAttribute('data-types', 'text');
  });
});

describe('token field insertion, history, and transfer', () => {
  it('replaces a selection when typing and prevents unsupported formatting', () => {
    const { field, output } = setup();
    field.focus();
    caret(field, { index: 0, offset: 0 }, { index: 2, offset: 5 });
    beforeInput(field, 'insertText', { data: 'New' });
    expect(output).toHaveTextContent(/^New$/);
    const bold = beforeInput(field, 'formatBold');
    expect(bold.defaultPrevented).toBe(true);
    expect(output).toHaveTextContent(/^New$/);
  });

  it('coalesces typing into one undo step and supports redo', async () => {
    const onValueChange = vi.fn();
    const { field, output } = setup({ onValueChange });
    field.focus();
    caret(field, { index: 2, offset: 5 });
    beforeInput(field, 'insertText', { data: '!' });
    await flush();
    beforeInput(field, 'insertText', { data: '?' });
    await flush();
    expect(output).toHaveTextContent('Hi Preact docs!?');
    fireEvent.keyDown(field, { key: 'z', ctrlKey: true });
    expect(output).toHaveTextContent(/^Hi Preact docs$/);
    expect(output).toHaveAttribute('data-types', 'text,token,text');
    expect(onValueChange).toHaveBeenLastCalledWith(latestValue);
    fireEvent.keyDown(field, { key: 'y', ctrlKey: true });
    expect(output).toHaveTextContent('Hi Preact docs!?');
    beforeInput(field, 'historyUndo');
    expect(output).toHaveTextContent(/^Hi Preact docs$/);
    beforeInput(field, 'historyRedo');
    expect(output).toHaveTextContent('Hi Preact docs!?');
  });

  it('starts a new undo step after the caret moves and restores deleted tokens', async () => {
    const { field, output } = setup();
    field.focus();
    caret(field, { index: 2, offset: 5 });
    beforeInput(field, 'insertText', { data: 'a' });
    await flush();
    setTokenFieldSelection(field, { index: 0, offset: 0 }, { index: 0, offset: 0 }, true);
    beforeInput(field, 'insertText', { data: 'b' });
    await flush();
    expect(output).toHaveTextContent(/^bHi Preact docsa$/);
    fireEvent.keyDown(field, { key: 'z', ctrlKey: true });
    expect(output).toHaveTextContent(/^Hi Preact docsa$/);

    await flush();
    caret(field, { index: 2, offset: 0 });
    beforeInput(field, 'deleteContentBackward');
    expect(output).toHaveAttribute('data-types', 'text');
    fireEvent.keyDown(field, { key: 'z', ctrlKey: true });
    expect(output).toHaveAttribute('data-types', 'text,token,text');
    expect(latestValue[1]).toMatchObject({ type: 'token', value: 'preact' });
  });

  it('inserts paragraphs and line breaks according to newline and submit settings', () => {
    const onSubmit = vi.fn();
    const single = setup({ initialValue: [{ type: 'text', text: 'a' }] });
    single.field.focus();
    caret(single.field, { index: 0, offset: 1 });
    beforeInput(single.field, 'insertParagraph');
    beforeInput(single.field, 'insertLineBreak');
    expect(text(latestValue)).toBe('a');
    single.unmount();

    const multi = setup({ allowsNewlines: true, initialValue: [{ type: 'text', text: 'a' }] });
    multi.field.focus();
    caret(multi.field, { index: 0, offset: 1 });
    beforeInput(multi.field, 'insertLineBreak');
    expect(text(latestValue)).toBe('a\n');
    expect(multi.field).toHaveAttribute('aria-multiline', 'true');
    multi.unmount();

    const submitting = setup({ allowsNewlines: true, onSubmit });
    submitting.field.focus();
    beforeInput(submitting.field, 'insertParagraph');
    expect(onSubmit).toHaveBeenCalledTimes(1);
    // Enter in a multiline field defers to the paragraph input instead of submitting on keydown.
    fireEvent.keyDown(submitting.field, { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('normalizes pasted newlines in single-line fields and keeps them in multiline fields', async () => {
    const clipboard = new TestDataTransfer();
    clipboard.setData('text/plain', 'a\r\nb');
    const single = setup({ initialValue: [] });
    caret(single.field, { index: 0, offset: 0 });
    fireEvent.paste(single.field, { clipboardData: clipboard });
    expect(text(latestValue)).toBe('a b');
    single.unmount();

    const multi = setup({ allowsNewlines: true, initialValue: [] });
    caret(multi.field, { index: 0, offset: 0 });
    fireEvent.paste(multi.field, { clipboardData: clipboard });
    expect(text(latestValue)).toBe('a\r\nb');
  });

  it('ignores malformed custom clipboard data', () => {
    const clipboard = new TestDataTransfer();
    clipboard.setData(TOKENS, '[{"type":"bogus"}]');
    clipboard.setData('text/plain', 'plain');
    const { field, output } = setup({ initialValue: [] });
    caret(field, { index: 0, offset: 0 });
    fireEvent.paste(field, { clipboardData: clipboard });
    expect(output).toHaveTextContent(/^plain$/);
    clipboard.setData(TOKENS, '{not json');
    fireEvent.paste(field, { clipboardData: clipboard });
    expect(output).toHaveTextContent(/^plainplain$/);
  });

  it('cuts the selection and pastes it back with token structure', async () => {
    const clipboard = new TestDataTransfer();
    const { field, output } = setup();
    field.focus();
    caret(field, { index: 0, offset: 3 }, { index: 2, offset: 0 });
    fireEvent.cut(field, { clipboardData: clipboard });
    expect(output).toHaveTextContent('Hi docs');
    expect(clipboard.getData('text/plain')).toBe('Preact');
    await flush();
    caret(field, { index: 0, offset: 8 });
    fireEvent.paste(field, { clipboardData: clipboard });
    expect(text(latestValue)).toBe('Hi  docsPreact');
    expect(output).toHaveAttribute('data-types', 'text,token,text');
  });

  it('inserts dropped and beforeinput-pasted data instead of an empty string', () => {
    const { field, output } = setup({ initialValue: [{ type: 'text', text: 'ab' }] });
    field.focus();
    const drop = new TestDataTransfer();
    drop.setData('text/plain', 'X');
    caret(field, { index: 0, offset: 1 });
    beforeInput(field, 'insertFromDrop', { dataTransfer: drop });
    expect(output).toHaveTextContent(/^aXb$/);

    const paste = new TestDataTransfer();
    paste.setData(TOKENS, JSON.stringify([{ type: 'token', text: 'Tok' }]));
    caret(field, { index: 0, offset: 0 });
    beforeInput(field, 'insertFromPaste', { dataTransfer: paste });
    expect(output).toHaveAttribute('data-types', 'text,token,text');
  });

  it('moves dragged content within the field using the drop position', () => {
    const { field, output } = setup({ initialValue: [{ type: 'text', text: 'abcdef' }] });
    field.focus();
    const textNode = field.querySelector('[data-preact-a11y-text]')!.firstChild!;
    Object.defineProperty(document, 'caretRangeFromPoint', {
      configurable: true,
      value: () => {
        const range = document.createRange();
        range.setStart(textNode, 5);
        return range;
      },
    });
    try {
      caret(field, { index: 0, offset: 0 }, { index: 0, offset: 2 });
      const transfer = new TestDataTransfer();
      fireEvent.dragStart(field, { dataTransfer: transfer });
      expect(transfer.getData('text/plain')).toBe('ab');
      fireEvent.drop(field, { dataTransfer: transfer });
      beforeInput(field, 'deleteByDrag');
      beforeInput(field, 'insertFromDrop', { dataTransfer: transfer });
      expect(output).toHaveTextContent(/^cdeabf$/);
    } finally {
      delete (document as unknown as Record<string, unknown>).caretRangeFromPoint;
    }
  });
});

describe('token field composition', () => {
  it('does not cancel composition input and reconciles the DOM at compositionend', async () => {
    const onValueChange = vi.fn();
    const { field, output } = setup({ onValueChange });
    field.focus();
    field.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    await flush();
    expect(field).toHaveAttribute('data-composing');
    const composing = beforeInput(field, 'insertCompositionText', {
      data: 'ka',
      isComposing: true,
    });
    expect(composing.defaultPrevented).toBe(false);
    expect(onValueChange).not.toHaveBeenCalled();

    // The browser edits the DOM directly, including adding a stray text node before the token.
    const first = field.querySelector('[data-preact-a11y-text]')!;
    first.textContent = 'Hi か';
    field.insertBefore(
      document.createTextNode('!'),
      field.querySelector('[data-preact-a11y-token]'),
    );
    act(() => {
      field.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    });
    await flush();
    expect(field).not.toHaveAttribute('data-composing');
    expect(output).toHaveTextContent('Hi か!Preact docs');
    expect(latestValue.find((segment) => segment.type === 'token')).toMatchObject({
      value: 'preact',
    });
    // The stray browser node is reverted; Preact owns the DOM again.
    expect(field.childNodes).toHaveLength(3);
  });

  it('ends composition when a non-composing input arrives first (Android)', async () => {
    const { field, output } = setup({ initialValue: [{ type: 'text', text: 'a' }] });
    field.focus();
    field.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    await flush();
    caret(field, { index: 0, offset: 1 });
    beforeInput(field, 'insertText', { data: 'b' });
    await flush();
    expect(field).not.toHaveAttribute('data-composing');
    expect(output).toHaveTextContent(/^ab$/);
  });
});

describe('token field semantics', () => {
  it('exposes labelling, required, invalid, and error message semantics', () => {
    setup({
      'aria-label': 'Search topics',
      description: 'Pick topics',
      errorMessage: 'Required',
      isInvalid: true,
      isRequired: true,
      role: 'searchbox',
    });
    const field = screen.getByRole('searchbox');
    expect(field).toHaveAccessibleName('Topics');
    expect(field).toHaveAttribute('aria-label', 'Search topics');
    expect(field).toHaveAttribute('aria-required', 'true');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription('Pick topics Required');
  });

  it('is neither editable nor focusable when disabled', () => {
    const onKeyDown = vi.fn();
    const { field, output } = setup({ isDisabled: true, onKeyDown });
    expect(field).toHaveAttribute('aria-disabled', 'true');
    expect(field).not.toHaveAttribute('tabindex');
    expect(field).not.toHaveAttribute('contenteditable', 'true');
    fireEvent.click(screen.getByText('Topics'));
    expect(field).not.toHaveFocus();
    fireEvent.keyDown(field, { key: 'a' });
    expect(onKeyDown).not.toHaveBeenCalled();
    beforeInput(field, 'insertText', { data: 'x' });
    expect(output).toHaveTextContent('Hi Preact docs');
  });

  it('stays focusable but does not edit when read only', () => {
    const clipboard = new TestDataTransfer();
    const { field, output } = setup({ isReadOnly: true });
    expect(field).toHaveAttribute('aria-readonly', 'true');
    expect(field).toHaveAttribute('tabindex', '0');
    field.focus();
    expect(field).toHaveFocus();
    const event = beforeInput(field, 'insertText', { data: 'x' });
    expect(event.defaultPrevented).toBe(true);
    caret(field, { index: 0, offset: 0 }, { index: 2, offset: 5 });
    fireEvent.cut(field, { clipboardData: clipboard });
    expect(clipboard.getData('text/plain')).toBe('Hi Preact docs');
    expect(output).toHaveTextContent('Hi Preact docs');
  });

  it('supports autoFocus, excludeFromTabOrder, and focus callbacks', () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    const onFocusChange = vi.fn();
    const { field } = setup({
      autoFocus: true,
      excludeFromTabOrder: true,
      onBlur,
      onFocus,
      onFocusChange,
    });
    expect(field).toHaveFocus();
    expect(field).toHaveAttribute('tabindex', '-1');
    expect(onFocus).toHaveBeenCalledTimes(1);
    field.blur();
    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(onFocusChange).toHaveBeenLastCalledWith(false);
  });

  it('selects a token on a screen reader virtual click', async () => {
    const { field } = setup();
    const token = field.querySelector<HTMLElement>('[data-preact-a11y-token]')!;
    fireEvent.click(token, { detail: 1 });
    expect(window.getSelection()!.isCollapsed).toBe(true);
    fireEvent.click(token, { detail: 0 });
    await flush();
    expect(window.getSelection()!.toString()).toBe('Preact');
    expect(token).toHaveAttribute('data-selected');
  });

  it('preserves backward selection direction with the upstream selected-range signature', () => {
    const { field } = setup();
    const listener = vi.fn();
    document.addEventListener('selectionchange', listener, { once: true });
    setTokenFieldSelection(
      field,
      { anchor: { index: 2, offset: 3 }, current: { index: 0, offset: 1 } },
      true,
    );
    const selection = window.getSelection()!;
    expect(selection.anchorNode?.textContent).toBe(' docs');
    expect(selection.anchorOffset).toBe(3);
    expect(selection.focusOffset).toBe(1);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
