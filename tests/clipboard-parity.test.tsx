import { fireEvent, render, screen } from '@testing-library/preact';
import { describe, expect, it, vi } from 'vitest';
import { isTextDropItem, useClipboard, type ClipboardProps, type TextDropItem } from '../src';
import { MockDataTransfer, asDataTransfer } from './dnd-helpers';

function dispatch(target: Element, type: string, clipboardData?: MockDataTransfer) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  if (clipboardData) {
    Object.defineProperty(event, 'clipboardData', { value: asDataTransfer(clipboardData) });
  }
  target.dispatchEvent(event);
  return event;
}

function Copyable(props: ClipboardProps) {
  const { clipboardProps } = useClipboard(props);
  return (
    <div {...clipboardProps} role="textbox" tabIndex={0}>
      Copy
    </div>
  );
}

function setup(props: ClipboardProps) {
  render(
    <>
      <Copyable {...props} />
      <button type="button">Other</button>
    </>,
  );
  return screen.getByRole('textbox');
}

describe('useClipboard (upstream parity)', () => {
  it('copies only while focused and only with getItems', () => {
    const onCopy = vi.fn();
    const target = setup({ getItems: () => [{ 'text/plain': 'hello world' }], onCopy });
    const unfocused = new MockDataTransfer();
    expect(dispatch(document.body, 'beforecopy').defaultPrevented).toBe(false);
    expect(dispatch(document.body, 'copy', unfocused).defaultPrevented).toBe(false);
    expect(unfocused.types).toEqual([]);

    target.focus();
    expect(dispatch(target, 'beforecopy').defaultPrevented).toBe(true);
    const transfer = new MockDataTransfer();
    expect(dispatch(target, 'copy', transfer).defaultPrevented).toBe(true);
    expect(transfer.getData('text/plain')).toBe('hello world');
    expect(onCopy).toHaveBeenCalledTimes(1);

    screen.getByRole('button').focus();
    expect(dispatch(document.body, 'beforecopy').defaultPrevented).toBe(false);
  });

  it('does not enable copying or cutting without getItems, or cutting without onCut', () => {
    const onCopy = vi.fn();
    const target = setup({ onCopy, onCut: vi.fn() });
    target.focus();
    expect(dispatch(target, 'beforecopy').defaultPrevented).toBe(false);
    expect(dispatch(target, 'copy', new MockDataTransfer()).defaultPrevented).toBe(false);
    expect(dispatch(target, 'beforecut').defaultPrevented).toBe(false);
    expect(dispatch(target, 'cut', new MockDataTransfer()).defaultPrevented).toBe(false);
    expect(onCopy).not.toHaveBeenCalled();
  });

  it('cuts only while focused and with both getItems and onCut', () => {
    const onCut = vi.fn();
    const getItems = vi.fn(() => [{ 'text/plain': 'cut me' }]);
    render(
      <>
        <Copyable getItems={getItems} onCut={onCut} />
        <Copyable getItems={getItems} />
      </>,
    );
    const [withCut, withoutCut] = screen.getAllByRole('textbox');
    expect(dispatch(document.body, 'cut', new MockDataTransfer()).defaultPrevented).toBe(false);

    withoutCut!.focus();
    expect(dispatch(withoutCut!, 'beforecut').defaultPrevented).toBe(false);
    expect(dispatch(withoutCut!, 'cut', new MockDataTransfer()).defaultPrevented).toBe(false);

    withCut!.focus();
    expect(dispatch(withCut!, 'beforecut').defaultPrevented).toBe(true);
    const transfer = new MockDataTransfer();
    expect(dispatch(withCut!, 'cut', transfer).defaultPrevented).toBe(true);
    expect(transfer.getData('text/plain')).toBe('cut me');
    expect(getItems).toHaveBeenLastCalledWith({ action: 'cut' });
    expect(onCut).toHaveBeenCalledTimes(1);
  });

  it('pastes only while focused and with onPaste', async () => {
    const onPaste = vi.fn();
    const target = setup({ onPaste });
    const transfer = new MockDataTransfer();
    transfer.setData('text/plain', 'pasted');
    expect(dispatch(document.body, 'paste', transfer).defaultPrevented).toBe(false);
    expect(onPaste).not.toHaveBeenCalled();

    target.focus();
    expect(dispatch(target, 'beforepaste').defaultPrevented).toBe(true);
    expect(dispatch(target, 'paste', transfer).defaultPrevented).toBe(true);
    const [item] = onPaste.mock.calls[0]![0] as TextDropItem[];
    expect(item && isTextDropItem(item)).toBe(true);
    expect(await item!.getText('text/plain')).toBe('pasted');
  });

  it('does not enable pasting without onPaste', () => {
    const target = setup({ getItems: () => [] });
    target.focus();
    expect(dispatch(target, 'beforepaste').defaultPrevented).toBe(false);
    expect(dispatch(target, 'paste', new MockDataTransfer()).defaultPrevented).toBe(false);
  });

  it('round-trips custom types and multiple items of multiple types', async () => {
    const onPaste = vi.fn();
    const target = setup({
      getItems: () => [
        { 'text/plain': 'one', 'application/x-item': '{"id":1}' },
        { 'text/plain': 'two', 'application/x-item': '{"id":2}' },
      ],
      onPaste,
    });
    target.focus();
    const transfer = new MockDataTransfer();
    dispatch(target, 'copy', transfer);
    expect(transfer.getData('text/plain')).toBe('one\ntwo');
    expect(transfer.getData('application/x-item')).toBe('{"id":1}');
    dispatch(target, 'paste', transfer);
    const items = onPaste.mock.calls[0]![0] as TextDropItem[];
    expect(items).toHaveLength(2);
    expect(await items[1]!.getText('application/x-item')).toBe('{"id":2}');
  });

  it('pastes files from the clipboard', async () => {
    const onPaste = vi.fn();
    const target = setup({ onPaste });
    target.focus();
    const transfer = new MockDataTransfer();
    transfer.addFile(new File(['img'], 'image.png', { type: 'image/png' }));
    dispatch(target, 'paste', transfer);
    expect(onPaste.mock.calls[0]![0]).toEqual([
      expect.objectContaining({ kind: 'file', name: 'image.png', type: 'image/png' }),
    ]);
  });

  it('stops handling events after unmount and when disabled', () => {
    const onCopy = vi.fn();
    const view = render(<Copyable getItems={() => [{ 'text/plain': 'x' }]} onCopy={onCopy} />);
    const target = screen.getByRole('textbox');
    fireEvent.focus(target);
    target.focus();
    view.rerender(<Copyable getItems={() => [{ 'text/plain': 'x' }]} isDisabled onCopy={onCopy} />);
    dispatch(target, 'copy', new MockDataTransfer());
    view.unmount();
    dispatch(document.body, 'copy', new MockDataTransfer());
    expect(onCopy).not.toHaveBeenCalled();
  });
});
