import { act, fireEvent, render, screen } from '@testing-library/preact';
import userEvent from '@testing-library/user-event';
import type { ComponentChildren } from 'preact';
import { createRef } from 'preact';
import { useRef } from 'preact/hooks';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  DIRECTORY_DRAG_TYPE,
  DragPreview,
  isDirectoryDropItem,
  isFileDropItem,
  isTextDropItem,
  useDrag,
  useDrop,
  type DirectoryDropItem,
  type DragOptions,
  type DragPreviewRenderer,
  type DropItem,
  type DropOptions,
} from '../src';
import { cancelKeyboardDrag } from '../src/dnd/keyboardManager';
import { destroyAnnouncer } from '../src/dnd/liveAnnouncer';
import { DragTypes } from '../src/dnd/types';
import { readFromDataTransfer, writeToDataTransfer } from '../src/dnd/dataTransfer';
import {
  MockDataTransfer,
  asDataTransfer,
  assertiveAnnouncements,
  describedBy,
  directoryEntry,
  fileEntry,
  mockMatchMedia,
  mockRects,
  mouseClick,
} from './dnd-helpers';

function Draggable({ label = 'Drag me', ...options }: Partial<DragOptions> & { label?: string }) {
  const drag = useDrag({ getItems: () => [{ 'text/plain': 'hello world' }], ...options });
  return (
    <div {...drag.dragProps} data-dragging={String(drag.isDragging)} role="button">
      {label}
      {options.hasDragButton ? <button {...drag.dragButtonProps} /> : null}
    </div>
  );
}

function Droppable({
  children = 'Drop here',
  ...options
}: Partial<DropOptions> & { children?: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  const drop = useDrop({ ref, ...options });
  return (
    <div {...drop.dropProps} data-droptarget={String(drop.isDropTarget)} ref={ref} role="button">
      {children}
      {options.hasDropButton ? <button {...drop.dropButtonProps} /> : null}
    </div>
  );
}

function PreviewExample({ offset }: { offset?: { x: number; y: number } }) {
  const preview = useRef<DragPreviewRenderer>(null);
  return (
    <>
      <Draggable preview={preview} />
      <DragPreview previewRef={preview}>
        {() =>
          offset ? { element: <div>Preview</div>, x: offset.x, y: offset.y } : <div>Preview</div>
        }
      </DragPreview>
    </>
  );
}

function ReplaceableTargets({ first, extra }: { first: boolean; extra?: boolean }) {
  return (
    <>
      <Draggable />
      {first ? <Droppable>First</Droppable> : null}
      <Droppable>Second</Droppable>
      {extra ? <Droppable>Extra</Droppable> : null}
    </>
  );
}

afterEach(() => {
  act(() => {
    cancelKeyboardDrag();
  });
  destroyAnnouncer();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('useDrag and useDrop: native drag and drop', () => {
  it('fires onDragMove only when the drag actually moves', () => {
    const onDragMove = vi.fn();
    render(<Draggable onDragMove={onDragMove} />);
    const source = screen.getByText('Drag me');
    const transfer = asDataTransfer(new MockDataTransfer());
    fireEvent.dragStart(source, { clientX: 1, clientY: 1, dataTransfer: transfer });
    fireEvent.drag(source, { clientX: 1, clientY: 1, dataTransfer: transfer });
    expect(onDragMove).not.toHaveBeenCalled();
    fireEvent.drag(source, { clientX: 5, clientY: 6, dataTransfer: transfer });
    fireEvent.drag(source, { clientX: 5, clientY: 6, dataTransfer: transfer });
    expect(onDragMove).toHaveBeenCalledTimes(1);
    expect(onDragMove).toHaveBeenCalledWith({ type: 'dragmove', x: 5, y: 6 });
  });

  it('fires onDropMove only when the pointer moves and exits on leave and drop', () => {
    const onDropEnter = vi.fn();
    const onDropMove = vi.fn();
    const onDropExit = vi.fn();
    const onDrop = vi.fn();
    render(
      <Droppable
        onDrop={onDrop}
        onDropEnter={onDropEnter}
        onDropExit={onDropExit}
        onDropMove={onDropMove}
      />,
    );
    const target = screen.getByText('Drop here');
    const transfer = new MockDataTransfer();
    transfer.setData('text/plain', 'hello');
    const dataTransfer = asDataTransfer(transfer);

    fireEvent.dragEnter(target, { clientX: 1, clientY: 1, dataTransfer });
    expect(onDropEnter).toHaveBeenCalledTimes(1);
    expect(target).toHaveAttribute('data-droptarget', 'true');
    fireEvent.dragOver(target, { clientX: 1, clientY: 1, dataTransfer });
    expect(onDropMove).not.toHaveBeenCalled();
    fireEvent.dragOver(target, { clientX: 2, clientY: 3, dataTransfer });
    fireEvent.dragOver(target, { clientX: 2, clientY: 3, dataTransfer });
    expect(onDropMove).toHaveBeenCalledTimes(1);
    expect(transfer.dropEffect).toBe('move');

    fireEvent.dragLeave(target, { clientX: 0, clientY: 0, dataTransfer });
    expect(onDropExit).toHaveBeenCalledTimes(1);
    expect(target).toHaveAttribute('data-droptarget', 'false');

    fireEvent.dragEnter(target, { clientX: 1, clientY: 1, dataTransfer });
    fireEvent.drop(target, { clientX: 1, clientY: 1, dataTransfer });
    expect(onDrop).toHaveBeenCalledTimes(1);
    expect(onDropExit).toHaveBeenCalledTimes(2);
  });

  it('does not fire enter/exit repeatedly for nested children', () => {
    const onDropEnter = vi.fn();
    const onDropExit = vi.fn();
    render(
      <Droppable onDropEnter={onDropEnter} onDropExit={onDropExit}>
        <span>Child</span>
      </Droppable>,
    );
    const target = screen.getByRole('button');
    const child = screen.getByText('Child');
    const dataTransfer = asDataTransfer(new MockDataTransfer());
    fireEvent.dragEnter(target, { dataTransfer });
    fireEvent.dragEnter(child, { dataTransfer });
    fireEvent.dragLeave(target, { dataTransfer, relatedTarget: child });
    expect(onDropEnter).toHaveBeenCalledTimes(1);
    expect(onDropExit).not.toHaveBeenCalled();
    fireEvent.dragLeave(child, { dataTransfer });
    expect(onDropExit).toHaveBeenCalledTimes(1);
  });

  it('fires onDropActivate after hovering, but not after leaving early', () => {
    vi.useFakeTimers();
    const onDropActivate = vi.fn();
    render(<Droppable onDropActivate={onDropActivate} />);
    const target = screen.getByText('Drop here');
    const dataTransfer = asDataTransfer(new MockDataTransfer());

    fireEvent.dragEnter(target, { clientX: 1, clientY: 1, dataTransfer });
    fireEvent.dragOver(target, { clientX: 2, clientY: 2, dataTransfer });
    act(() => {
      vi.advanceTimersByTime(500);
    });
    fireEvent.dragLeave(target, { dataTransfer });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onDropActivate).not.toHaveBeenCalled();

    fireEvent.dragEnter(target, { clientX: 1, clientY: 1, dataTransfer });
    fireEvent.dragOver(target, { clientX: 3, clientY: 3, dataTransfer });
    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(onDropActivate).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'dropactivate', x: 3, y: 3 }),
    );
  });

  it('negotiates the drop operation from effectAllowed, getDropOperation, and modifier keys', () => {
    const getDropOperation = vi.fn((_types: DragTypes, allowed: string[]) => allowed[0] as 'move');
    render(<Droppable getDropOperation={getDropOperation} />);
    const target = screen.getByText('Drop here');
    const transfer = new MockDataTransfer();
    const dataTransfer = asDataTransfer(transfer);

    transfer.effectAllowed = 'all';
    fireEvent.dragEnter(target, { clientX: 1, clientY: 1, dataTransfer });
    expect(getDropOperation).toHaveBeenLastCalledWith(expect.any(DragTypes), [
      'move',
      'copy',
      'link',
    ]);
    expect(transfer.dropEffect).toBe('move');

    fireEvent.dragOver(target, { clientX: 1, clientY: 1, dataTransfer, ctrlKey: true });
    expect(getDropOperation).toHaveBeenLastCalledWith(expect.any(DragTypes), ['copy']);
    expect(transfer.dropEffect).toBe('copy');

    fireEvent.dragOver(target, { clientX: 1, clientY: 1, dataTransfer, altKey: true });
    expect(transfer.dropEffect).toBe('link');

    transfer.effectAllowed = 'copyMove';
    fireEvent.dragOver(target, { clientX: 1, clientY: 1, dataTransfer, altKey: true });
    // Alt requests a link, which the source does not allow.
    expect(transfer.dropEffect).toBe('none');
    expect(target).toHaveAttribute('data-droptarget', 'false');
  });

  it('uses Mac modifier keys on macOS', () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
    render(<Droppable />);
    const target = screen.getByText('Drop here');
    const transfer = new MockDataTransfer();
    transfer.effectAllowed = 'all';
    const dataTransfer = asDataTransfer(transfer);
    fireEvent.dragEnter(target, { dataTransfer, altKey: true });
    expect(transfer.dropEffect).toBe('copy');
    fireEvent.dragOver(target, { clientX: 4, dataTransfer, metaKey: true });
    expect(transfer.dropEffect).toBe('move');
    fireEvent.dragOver(target, { clientX: 5, dataTransfer, ctrlKey: true });
    expect(transfer.dropEffect).toBe('link');
  });

  it('limits operations with getAllowedDropOperations even when the browser reports all', () => {
    const onDragEnd = vi.fn();
    const onDrop = vi.fn();
    render(
      <>
        <Draggable getAllowedDropOperations={() => ['copy']} onDragEnd={onDragEnd} />
        <Droppable onDrop={onDrop} />
      </>,
    );
    const source = screen.getByText('Drag me');
    const target = screen.getByText('Drop here');
    const transfer = new MockDataTransfer();
    const dataTransfer = asDataTransfer(transfer);
    fireEvent.dragStart(source, { dataTransfer });
    expect(transfer.effectAllowed).toBe('copy');

    transfer.effectAllowed = 'all';
    fireEvent.dragEnter(target, { dataTransfer });
    expect(transfer.dropEffect).toBe('copy');
    fireEvent.drop(target, { dataTransfer });
    expect(onDrop).toHaveBeenCalledWith(expect.objectContaining({ dropOperation: 'copy' }));

    // Some browsers report dropEffect "none" in dragend; the accepted effect wins.
    transfer.dropEffect = 'none';
    fireEvent.dragEnd(source, { dataTransfer });
    expect(onDragEnd).toHaveBeenCalledWith(expect.objectContaining({ dropOperation: 'copy' }));
  });

  it('does not accept a drag when getDropOperation returns cancel', () => {
    const onDrop = vi.fn();
    const onDropEnter = vi.fn();
    render(
      <Droppable getDropOperation={() => 'cancel'} onDrop={onDrop} onDropEnter={onDropEnter} />,
    );
    const target = screen.getByText('Drop here');
    const transfer = new MockDataTransfer();
    const dataTransfer = asDataTransfer(transfer);
    expect(fireEvent.dragEnter(target, { dataTransfer })).toBe(true);
    expect(transfer.dropEffect).toBe('none');
    expect(fireEvent.drop(target, { dataTransfer })).toBe(true);
    expect(onDrop).not.toHaveBeenCalled();
    expect(onDropEnter).not.toHaveBeenCalled();
  });

  it('supports isDisabled on both hooks', async () => {
    const onDragStart = vi.fn();
    const onDrop = vi.fn();
    const user = userEvent.setup();
    render(
      <>
        <Draggable isDisabled onDragStart={onDragStart} />
        <Droppable isDisabled onDrop={onDrop} />
      </>,
    );
    const source = screen.getByText('Drag me');
    const target = screen.getByText('Drop here');
    expect(source).toHaveAttribute('draggable', 'false');
    expect(source).not.toHaveAttribute('tabindex');
    expect(source).not.toHaveAttribute('aria-describedby');
    expect(target).not.toHaveAttribute('tabindex');

    source.tabIndex = 0;
    source.focus();
    await user.keyboard('{Enter}');
    expect(onDragStart).not.toHaveBeenCalled();
    const dataTransfer = asDataTransfer(new MockDataTransfer());
    fireEvent.dragEnter(target, { dataTransfer });
    fireEvent.drop(target, { dataTransfer });
    expect(onDrop).not.toHaveBeenCalled();
  });

  it('only marks the source as dragging after the browser captures the drag image', () => {
    vi.useFakeTimers();
    render(<Draggable />);
    const source = screen.getByText('Drag me');
    fireEvent.dragStart(source, { dataTransfer: asDataTransfer(new MockDataTransfer()) });
    expect(source).toHaveAttribute('data-dragging', 'false');
    act(() => {
      vi.advanceTimersByTime(50);
    });
    expect(source).toHaveAttribute('data-dragging', 'true');
    fireEvent.dragEnd(source, { dataTransfer: asDataTransfer(new MockDataTransfer()) });
    expect(source).toHaveAttribute('data-dragging', 'false');
  });

  it('ends the drag when the source unmounts mid-drag', () => {
    const onDragEnd = vi.fn();
    const view = render(<Draggable onDragEnd={onDragEnd} />);
    fireEvent.dragStart(screen.getByText('Drag me'), {
      dataTransfer: asDataTransfer(new MockDataTransfer()),
    });
    // Preact 11 defers effect cleanups on unmount; act flushes them.
    act(() => {
      view.unmount();
    });
    expect(onDragEnd).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'dragend', dropOperation: 'cancel' }),
    );
  });

  describe('drag preview', () => {
    it('keeps the pointer offset, or centres the preview when the pointer is outside of it', () => {
      mockRects(100, 50);
      render(<PreviewExample />);
      const source = screen.getByText('Drag me');
      const inside = new MockDataTransfer();
      fireEvent.dragStart(source, {
        clientX: 20,
        clientY: 10,
        dataTransfer: asDataTransfer(inside),
      });
      expect(inside.setDragImage).toHaveBeenCalledWith(expect.any(HTMLElement), 20, 10);
      fireEvent.dragEnd(source, { dataTransfer: asDataTransfer(inside) });

      vi.restoreAllMocks();
      const rect = mockRects(100, 50);
      rect.mockImplementationOnce(() => ({ x: 0, y: 0, width: 10, height: 10 }) as DOMRect);
      const outside = new MockDataTransfer();
      fireEvent.dragStart(source, {
        clientX: 60,
        clientY: 30,
        dataTransfer: asDataTransfer(outside),
      });
      expect(outside.setDragImage).toHaveBeenCalledWith(expect.any(HTMLElement), 5, 5);
    });

    it('uses and clamps the offset returned by the preview renderer', () => {
      mockRects(100, 50);
      const view = render(<PreviewExample offset={{ x: 4, y: 6 }} />);
      const source = screen.getByText('Drag me');
      const first = new MockDataTransfer();
      fireEvent.dragStart(source, {
        clientX: 20,
        clientY: 10,
        dataTransfer: asDataTransfer(first),
      });
      expect(first.setDragImage).toHaveBeenCalledWith(expect.any(HTMLElement), 4, 6);
      fireEvent.dragEnd(source, { dataTransfer: asDataTransfer(first) });

      view.rerender(<PreviewExample offset={{ x: 500, y: -5 }} />);
      const second = new MockDataTransfer();
      fireEvent.dragStart(source, {
        clientX: 20,
        clientY: 10,
        dataTransfer: asDataTransfer(second),
      });
      expect(second.setDragImage).toHaveBeenCalledWith(expect.any(HTMLElement), 100, 0);
    });

    it('skips setDragImage when the renderer returns nothing', () => {
      const preview = createRef<DragPreviewRenderer>();
      render(
        <>
          <Draggable preview={preview} />
          <DragPreview previewRef={preview}>{() => null}</DragPreview>
        </>,
      );
      const transfer = new MockDataTransfer();
      fireEvent.dragStart(screen.getByText('Drag me'), { dataTransfer: asDataTransfer(transfer) });
      expect(transfer.setDragImage).not.toHaveBeenCalled();
    });
  });
});

describe('drag data', () => {
  it('writes a single item of a custom type natively', () => {
    const transfer = new MockDataTransfer();
    writeToDataTransfer(asDataTransfer(transfer), [{ 'application/x-custom': 'one' }]);
    expect(transfer.types).toEqual(['application/x-custom']);
    const items = readFromDataTransfer(asDataTransfer(transfer));
    expect(items).toHaveLength(1);
    expect(items[0]!.kind).toBe('text');
  });

  it('round-trips multiple items and representations through the custom mime type', async () => {
    const transfer = new MockDataTransfer();
    writeToDataTransfer(asDataTransfer(transfer), [
      { 'text/plain': 'a', 'application/x-custom': '1' },
      { 'text/plain': 'b' },
      { 'application/x-custom': '3' },
    ]);
    expect(transfer.getData('text/plain')).toBe('a\nb');
    // Non-text native types only carry the first item.
    expect(transfer.getData('application/x-custom')).toBe('1');
    expect(transfer.types).toContain('application/vnd.preact-a11y.items+json');
    const items = readFromDataTransfer(asDataTransfer(transfer));
    expect(items).toHaveLength(3);
    const texts = items.filter(isTextDropItem);
    expect([...texts[0]!.types]).toEqual(['text/plain', 'application/x-custom']);
    expect(await texts[2]!.getText('application/x-custom')).toBe('3');
  });

  it('reads React Aria multi-item payloads and survives malformed custom data', async () => {
    const reactAria = new MockDataTransfer();
    reactAria.setData('text/plain', 'x\ny');
    reactAria.setData(
      'application/vnd.react-aria.items+json',
      '[{"text/plain":"x"},{"text/plain":"y"}]',
    );
    const interop = readFromDataTransfer(asDataTransfer(reactAria));
    expect(interop).toHaveLength(2);

    const broken = new MockDataTransfer();
    broken.setData('text/plain', 'fallback');
    broken.setData('application/vnd.preact-a11y.items+json', '{not json');
    const items = readFromDataTransfer(asDataTransfer(broken));
    expect(items).toHaveLength(1);
    const item = items[0]!;
    expect(isTextDropItem(item) && [...item.types]).toEqual(['text/plain']);
    expect(isTextDropItem(item) && (await item.getText('text/plain'))).toBe('fallback');
    expect(readFromDataTransfer(null)).toEqual([]);
  });

  it('reads files, unknown file types, and text together', async () => {
    const transfer = new MockDataTransfer();
    transfer.setData('text/plain', 'caption');
    const png = new File(['png-bytes'], 'image.png', { type: 'image/png' });
    const unknown = new File(['data'], 'data.bin', { type: '' });
    transfer.addFile(png, fileEntry(png));
    transfer.addFile(unknown);
    // Firefox can expose phantom file items without entries.
    transfer.addFile(null, null, 'image/png');
    const items = readFromDataTransfer(asDataTransfer(transfer));
    expect(items.map((item) => item.kind)).toEqual(['file', 'file', 'text']);
    const [first, second] = items.filter(isFileDropItem);
    expect(first).toMatchObject({ name: 'image.png', type: 'image/png' });
    expect(await first!.getText()).toBe('png-bytes');
    expect(await first!.getFile()).toBe(png);
    expect(second!.type).toBe('application/octet-stream');
  });

  it('reads directories with paginated readers', async () => {
    const a = new File(['a'], 'a.txt', { type: 'text/plain' });
    const b = new File(['b'], 'b.txt', { type: 'text/plain' });
    const nested = directoryEntry('nested', []);
    const transfer = new MockDataTransfer();
    transfer.addFile(null, directoryEntry('folder', [[fileEntry(a), nested], [fileEntry(b)]]), '');
    const [item] = readFromDataTransfer(asDataTransfer(transfer));
    expect(item && isDirectoryDropItem(item)).toBe(true);
    const entries: DropItem[] = [];
    for await (const entry of (item as DirectoryDropItem).getEntries()) entries.push(entry);
    expect(entries.map((entry) => ('name' in entry ? entry.name : ''))).toEqual([
      'a.txt',
      'nested',
      'b.txt',
    ]);
    expect(entries.map((entry) => entry.kind)).toEqual(['file', 'directory', 'file']);
  });

  it('falls back to native types and files when items are unavailable', async () => {
    const transfer = new MockDataTransfer();
    transfer.setData('text/uri-list', 'https://example.com');
    transfer.addFile(new File(['x'], 'x.txt', { type: 'text/plain' }));
    transfer.hideItems = true;
    const items = readFromDataTransfer(asDataTransfer(transfer));
    expect(items.map((item) => item.kind)).toEqual(['file', 'text']);
    const text = items.find(isTextDropItem)!;
    expect(await text.getText('text/uri-list')).toBe('https://example.com');
  });

  it('derives drag types from DataTransfer items for getDropOperation', () => {
    const seen: DragTypes[] = [];
    render(
      <Droppable
        getDropOperation={(types) => {
          seen.push(types);
          return 'copy';
        }}
      />,
    );
    const target = screen.getByText('Drop here');
    const transfer = new MockDataTransfer();
    transfer.setData('application/vnd.preact-a11y.items+json', '[]');
    transfer.addFile(new File(['x'], 'a.png', { type: 'image/png' }));
    transfer.addFile(new File(['x'], 'b', { type: '' }));
    fireEvent.dragEnter(target, { dataTransfer: asDataTransfer(transfer) });
    const types = seen.at(-1)!;
    expect([...types.types]).toEqual(['image/png', 'application/octet-stream']);
    expect(types.has('image/*')).toBe(true);
    expect(types.has('text/*')).toBe(false);
    expect(types.has(DIRECTORY_DRAG_TYPE)).toBe(true);
    expect(types.has(['text/plain', 'image/png'])).toBe(true);
    expect(types.has('*/*')).toBe(true);
  });

  it('assumes any type may match when Safari hides file types during dragover', () => {
    const transfer = new MockDataTransfer();
    transfer.addFile(new File(['x'], 'a.png', { type: 'image/png' }));
    transfer.hideItems = true;
    const types = new DragTypes(asDataTransfer(transfer));
    expect(types.has('application/pdf')).toBe(true);
    expect(new DragTypes(['text/plain']).has('application/pdf')).toBe(false);
  });
});

describe('keyboard drag and drop', () => {
  it('performs a full keyboard drag with announcements, descriptions, and enter/exit events', async () => {
    mockRects(100, 50);
    const onDragStart = vi.fn();
    const onDragEnd = vi.fn();
    const onDropEnter = vi.fn();
    const onDropExit = vi.fn();
    const onDrop = vi.fn();
    const onDropEnter2 = vi.fn();
    const onDropExit2 = vi.fn();
    const onDrop2 = vi.fn();
    const user = userEvent.setup();
    render(
      <>
        <Draggable onDragEnd={onDragEnd} onDragStart={onDragStart} />
        <Droppable onDrop={onDrop} onDropEnter={onDropEnter} onDropExit={onDropExit} />
        <Droppable onDrop={onDrop2} onDropEnter={onDropEnter2} onDropExit={onDropExit2}>
          Drop here 2
        </Droppable>
      </>,
    );
    const source = screen.getByText('Drag me');
    const target = screen.getByText('Drop here');
    const target2 = screen.getByText('Drop here 2');

    await user.tab();
    expect(source).toHaveFocus();
    expect(describedBy(source)).toBe('Press Enter to start dragging.');

    await user.keyboard('{Enter}');
    expect(source).toHaveAttribute('data-dragging', 'true');
    expect(onDragStart).toHaveBeenCalledWith({ type: 'dragstart', x: 50, y: 25 });
    expect(target).toHaveFocus();
    expect(target).toHaveAttribute('data-droptarget', 'true');
    expect(describedBy(target)).toBe('Press Enter to drop. Press Escape to cancel drag.');
    expect(describedBy(source)).toBe('Dragging. Press Enter to cancel drag.');
    expect(onDropEnter).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'dropenter', x: 50, y: 25, dropOperation: 'move' }),
    );
    expect(assertiveAnnouncements()).toContain(
      'Started dragging. Press Tab to navigate to a drop target, then press Enter to drop, or press Escape to cancel.',
    );

    await user.tab();
    expect(target2).toHaveFocus();
    expect(onDropExit).toHaveBeenCalledTimes(1);
    expect(onDropEnter2).toHaveBeenCalledTimes(1);
    expect(target).toHaveAttribute('data-droptarget', 'false');
    expect(target2).toHaveAttribute('data-droptarget', 'true');

    await user.keyboard('{Enter}');
    expect(onDrop).not.toHaveBeenCalled();
    expect(onDrop2).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'drop', x: 50, y: 25, dropOperation: 'move' }),
    );
    expect(await onDrop2.mock.calls[0]![0].items[0].getText('text/plain')).toBe('hello world');
    expect(onDragEnd).toHaveBeenCalledWith({
      type: 'dragend',
      x: 50,
      y: 25,
      dropOperation: 'move',
    });
    expect(onDropExit2).toHaveBeenCalledTimes(1);
    expect(assertiveAnnouncements()).toContain('Drop complete.');
    expect(source).toHaveAttribute('data-dragging', 'false');
    expect(target).not.toHaveAttribute('aria-describedby');
    expect(source).toHaveFocus();
  });

  it('tabs forward and backward through valid targets and back to the source', async () => {
    const user = userEvent.setup();
    const onDragEnd = vi.fn();
    render(
      <>
        <Draggable onDragEnd={onDragEnd} />
        <input aria-label="Not a target" />
        <Droppable>One</Droppable>
        <Droppable getDropOperation={() => 'cancel'}>Rejects</Droppable>
        <div aria-hidden="true">
          <Droppable>Hidden</Droppable>
        </div>
        <Droppable>Two</Droppable>
      </>,
    );
    const source = screen.getByText('Drag me');
    source.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByText('One')).toHaveFocus();
    await user.tab();
    expect(screen.getByText('Two')).toHaveFocus();
    await user.tab();
    expect(source).toHaveFocus();
    await user.tab();
    expect(screen.getByText('One')).toHaveFocus();
    await user.tab({ shift: true });
    expect(source).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByText('Two')).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByText('One')).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(screen.getByText('Two')).toHaveFocus();

    // Tab back to the source, then Enter cancels the drag.
    await user.tab();
    expect(source).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onDragEnd).toHaveBeenCalledWith(expect.objectContaining({ dropOperation: 'cancel' }));
    expect(assertiveAnnouncements()).toContain('Drop canceled.');
  });

  it('prefers a drop target that contains the drag source', async () => {
    const user = userEvent.setup();
    render(
      <>
        <Droppable>Elsewhere</Droppable>
        <Droppable>
          Parent
          <Draggable />
        </Droppable>
      </>,
    );
    screen.getByText('Drag me').focus();
    await user.keyboard('{Enter}');
    expect(screen.getByText('Parent')).toHaveFocus();
  });

  it('cancels with Escape and restores focus', async () => {
    const user = userEvent.setup();
    const onDragEnd = vi.fn();
    const onDropExit = vi.fn();
    render(
      <>
        <Draggable onDragEnd={onDragEnd} />
        <Droppable onDropExit={onDropExit} />
      </>,
    );
    const source = screen.getByText('Drag me');
    source.focus();
    await user.keyboard('{Enter}');
    await user.keyboard('{Escape}');
    expect(onDragEnd).toHaveBeenCalledWith(expect.objectContaining({ dropOperation: 'cancel' }));
    expect(onDropExit).toHaveBeenCalledTimes(1);
    expect(source).toHaveFocus();
  });

  it('hides non-target content from assistive technology while dragging', async () => {
    const user = userEvent.setup();
    render(
      <>
        <Draggable />
        <input aria-label="Field" />
        <Droppable />
        <button type="button">Other</button>
        <Droppable>Drop here 2</Droppable>
        <span>Text</span>
      </>,
    );
    screen.getByText('Drag me').focus();
    expect(screen.getAllByRole('button')).toHaveLength(4);
    await user.keyboard('{Enter}');
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Drag me',
      'Drop here',
      'Drop here 2',
    ]);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByText('Text')).toHaveAttribute('aria-hidden', 'true');
    // The live region stays exposed.
    expect(document.querySelector('[data-live-announcer]')).not.toHaveAttribute('aria-hidden');
    await user.keyboard('{Escape}');
    expect(screen.getByText('Text')).not.toHaveAttribute('aria-hidden');
    expect(screen.getAllByRole('button')).toHaveLength(4);
  });

  it('moves to another target when the current one is removed, and picks up new ones', async () => {
    const user = userEvent.setup();
    const view = render(<ReplaceableTargets first />);
    screen.getByText('Drag me').focus();
    await user.keyboard('{Enter}');
    expect(screen.getByText('First')).toHaveFocus();
    view.rerender(<ReplaceableTargets first={false} />);
    await act(async () => {});
    expect(screen.getByText('Second')).toHaveFocus();
    view.rerender(<ReplaceableTargets extra first={false} />);
    await act(async () => {});
    await user.tab();
    expect(screen.getByText('Extra')).toHaveFocus();
  });

  it('swallows keys and pointer events during a drag', async () => {
    const user = userEvent.setup();
    const onKeyDown = vi.fn();
    const onPointerDown = vi.fn();
    render(
      <>
        <Draggable />
        <div onKeyDown={onKeyDown} onPointerDown={onPointerDown}>
          <Droppable />
        </div>
      </>,
    );
    screen.getByText('Drag me').focus();
    await user.keyboard('{Enter}');
    await user.keyboard('a');
    fireEvent.pointerDown(screen.getByText('Drop here'));
    expect(onKeyDown).not.toHaveBeenCalled();
    expect(onPointerDown).not.toHaveBeenCalled();
  });

  it('activates the current target with Alt + Enter', async () => {
    const user = userEvent.setup();
    const onDropActivate = vi.fn();
    const onDrop = vi.fn();
    render(
      <>
        <Draggable />
        <Droppable onDrop={onDrop} onDropActivate={onDropActivate} />
      </>,
    );
    screen.getByText('Drag me').focus();
    await user.keyboard('{Enter}');
    await user.keyboard('{Alt>}{Enter}{/Alt}');
    expect(onDropActivate).toHaveBeenCalledWith(expect.objectContaining({ type: 'dropactivate' }));
    expect(onDrop).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(onDrop).toHaveBeenCalledTimes(1);
  });

  it('respects getAllowedDropOperations and getDropOperation in keyboard drops', async () => {
    const user = userEvent.setup();
    const onDrop = vi.fn();
    render(
      <>
        <Draggable getAllowedDropOperations={() => ['copy', 'link']} />
        <Droppable getDropOperation={() => 'move'}>Wants move</Droppable>
        <Droppable
          getDropOperation={(_types, allowed) => (allowed.includes('link') ? 'link' : 'cancel')}
          onDrop={onDrop}
        >
          Links
        </Droppable>
      </>,
    );
    screen.getByText('Drag me').focus();
    await user.keyboard('{Enter}');
    expect(screen.getByText('Links')).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onDrop).toHaveBeenCalledWith(expect.objectContaining({ dropOperation: 'link' }));
  });

  it('starts from an explicit drag button and focuses drop buttons', async () => {
    const user = userEvent.setup();
    const onDrop = vi.fn();
    render(
      <>
        <Draggable hasDragButton />
        <Droppable hasDropButton onDrop={onDrop} />
      </>,
    );
    const dragButton = screen.getByRole('button', { name: 'Drag' });
    expect(screen.getByText('Drag me')).not.toHaveAttribute('tabindex');
    // A real mouse click does not start an accessible drag.
    act(() => mouseClick(dragButton));
    expect(screen.getByText('Drag me')).toHaveAttribute('data-dragging', 'false');
    dragButton.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByText('Drag me')).toHaveAttribute('data-dragging', 'true');
    expect(screen.getByRole('button', { name: 'Dragging' })).toBeInTheDocument();
    const dropButton = screen.getByRole('button', { name: 'Drop' });
    expect(dropButton).toHaveFocus();
    expect(describedBy(dropButton)).toBe('Press Enter to drop. Press Escape to cancel drag.');
    await user.keyboard('{Enter}');
    expect(onDrop).toHaveBeenCalledTimes(1);
  });

  it('does not start a drag from Space or from Enter on a descendant', async () => {
    const user = userEvent.setup();
    const onDragStart = vi.fn();
    function WithChild() {
      const drag = useDrag({ getItems: () => [{ 'text/plain': 'x' }], onDragStart });
      return (
        <div {...drag.dragProps} role="button">
          Source
          <input aria-label="Inner" />
        </div>
      );
    }
    render(<WithChild />);
    screen.getByText('Source').focus();
    await user.keyboard(' ');
    screen.getByRole('textbox').focus();
    await user.keyboard('{Enter}');
    expect(onDragStart).not.toHaveBeenCalled();
  });
});

describe('screen reader drag and drop', () => {
  beforeEach(() => {
    // Reset the shared modality to virtual.
    fireEvent.click(document.body, { detail: 0 });
  });

  it('starts with a virtual click, drops with a virtual click, and does not move focus', () => {
    const onDrop = vi.fn();
    render(
      <>
        <Draggable />
        <Droppable onDrop={onDrop} />
      </>,
    );
    const source = screen.getByText('Drag me');
    const target = screen.getByText('Drop here');
    expect(describedBy(source)).toBe('Click to start dragging.');
    act(() => {
      source.focus();
      fireEvent.click(source, { detail: 0 });
    });
    expect(source).toHaveAttribute('data-dragging', 'true');
    expect(source).toHaveFocus();
    expect(describedBy(source)).toBe('Dragging. Click to cancel drag.');
    expect(describedBy(target)).toBe('Click to drop.');
    expect(assertiveAnnouncements()).toContain(
      'Started dragging. Navigate to a drop target, then click or press Enter to drop.',
    );
    act(() => {
      fireEvent.click(target, { detail: 0 });
    });
    expect(onDrop).toHaveBeenCalledTimes(1);
    expect(source).toHaveAttribute('data-dragging', 'false');
  });

  it('cancels when the source is clicked again, also for virtual pointer events', () => {
    const onDragEnd = vi.fn();
    render(
      <>
        <Draggable onDragEnd={onDragEnd} />
        <Droppable />
      </>,
    );
    const source = screen.getByText('Drag me');
    act(() => {
      fireEvent.click(source, { detail: 0 });
    });
    act(() => {
      fireEvent.pointerDown(source, { width: 0, height: 0 });
      fireEvent.click(source, { detail: 1 });
    });
    expect(onDragEnd).toHaveBeenCalledWith(expect.objectContaining({ dropOperation: 'cancel' }));
    expect(describedBy(source)).toBe('Click to start dragging.');
  });

  it('ignores real mouse clicks to start, and during a drag', () => {
    const onDrop = vi.fn();
    render(
      <>
        <Draggable />
        <Droppable onDrop={onDrop} />
      </>,
    );
    const source = screen.getByText('Drag me');
    act(() => mouseClick(source));
    expect(source).toHaveAttribute('data-dragging', 'false');
    act(() => {
      fireEvent.click(source, { detail: 0 });
    });
    act(() => mouseClick(screen.getByText('Drop here')));
    expect(onDrop).not.toHaveBeenCalled();
    expect(source).toHaveAttribute('data-dragging', 'true');
  });

  it('follows screen reader focus between targets and keeps focus on targets', async () => {
    const onDropEnter = vi.fn();
    const onDrop2 = vi.fn();
    render(
      <>
        <Draggable />
        <button type="button">Outside</button>
        <Droppable onDropEnter={onDropEnter} />
        <Droppable onDrop={onDrop2}>Drop here 2</Droppable>
      </>,
    );
    const source = screen.getByText('Drag me');
    const target = screen.getByText('Drop here');
    const target2 = screen.getByText('Drop here 2');
    act(() => {
      source.focus();
      fireEvent.click(source, { detail: 0 });
    });
    // Focusing a non-target returns focus to the drag source when no target is current.
    act(() => screen.getByText('Outside').focus());
    expect(source).toHaveFocus();

    act(() => target.focus());
    expect(onDropEnter).toHaveBeenCalledTimes(1);
    expect(target).toHaveAttribute('data-droptarget', 'true');
    act(() => screen.getByText('Outside').focus());
    expect(target).toHaveFocus();

    // Blurring to nothing restores focus to the current target.
    act(() => target.blur());
    await act(async () => {});
    expect(target).toHaveFocus();

    act(() => target2.focus());
    expect(target2).toHaveAttribute('data-droptarget', 'true');
    await userEvent.setup().keyboard('{Enter}');
    expect(onDrop2).toHaveBeenCalledTimes(1);
  });

  it('uses touch descriptions on coarse pointers', () => {
    const restore = mockMatchMedia((query) => query === '(pointer: coarse)');
    onTestFinished(restore);
    render(
      <>
        <Draggable />
        <Droppable />
      </>,
    );
    const source = screen.getByText('Drag me');
    expect(describedBy(source)).toBe('Double tap to start dragging.');
    act(() => {
      fireEvent.click(source, { detail: 0 });
    });
    expect(describedBy(source)).toBe('Dragging. Double tap to cancel drag.');
    expect(describedBy(screen.getByText('Drop here'))).toBe('Double tap to drop.');
    expect(assertiveAnnouncements()).toContain(
      'Started dragging. Navigate to a drop target, then double tap to drop.',
    );
  });

  it('starts an accessible drag when Android TalkBack fires a native dragstart', () => {
    const onDragStart = vi.fn();
    render(
      <>
        <Draggable onDragStart={onDragStart} />
        <Droppable />
      </>,
    );
    const source = screen.getByText('Drag me');
    const transfer = new MockDataTransfer();
    fireEvent.pointerDown(source, { width: 0, height: 0 });
    const allowed = fireEvent.dragStart(source, { dataTransfer: asDataTransfer(transfer) });
    expect(allowed).toBe(false);
    expect(transfer.types).toEqual([]);
    expect(source).toHaveAttribute('data-dragging', 'true');
    expect(onDragStart).toHaveBeenCalledTimes(1);
  });
});
