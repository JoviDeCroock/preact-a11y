import { vi } from 'vitest';

// jsdom has no DragEvent; without it, drag events lose their pointer coordinates and modifiers.
if (typeof window !== 'undefined' && !('DragEvent' in window)) {
  class DragEvent extends MouseEvent {}
  Object.defineProperty(window, 'DragEvent', { configurable: true, value: DragEvent });
}

/**
 * user-event's pointer events have pressure 0, which looks like a screen reader's virtual pointer,
 * so real mouse clicks are dispatched by hand.
 */
export function mouseClick(element: Element) {
  const init = {
    pointerType: 'mouse',
    width: 1,
    height: 1,
    pressure: 0.5,
    detail: 1,
    bubbles: true,
  };
  element.dispatchEvent(new PointerEvent('pointerdown', init));
  element.dispatchEvent(new MouseEvent('mousedown', init));
  element.dispatchEvent(new PointerEvent('pointerup', init));
  element.dispatchEvent(new MouseEvent('mouseup', init));
  element.dispatchEvent(new MouseEvent('click', { ...init, cancelable: true }));
}

export function mockMatchMedia(matches: (query: string) => boolean) {
  const original = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    matches: matches(query),
    media: query,
  })) as typeof window.matchMedia;
  return () => {
    window.matchMedia = original;
  };
}

interface FileEntry {
  file?: File | null;
  entry?: unknown;
  type: string;
}

/** A DataTransfer stand-in that models string items, file items, and directory entries. */
export class MockDataTransfer {
  private data = new Map<string, string>();
  private fileItems: FileEntry[] = [];
  dropEffect: DataTransfer['dropEffect'] = 'none';
  effectAllowed: DataTransfer['effectAllowed'] = 'uninitialized';
  setDragImage = vi.fn();
  /** Simulates Safari, which hides item types during dragover. */
  hideItems = false;

  get types() {
    const types = [...this.data.keys()];
    if (this.fileItems.length) types.push('Files');
    return types;
  }

  get items() {
    if (this.hideItems) return [] as unknown as DataTransferItemList;
    return [
      ...[...this.data.keys()].map((type) => ({ kind: 'string', type, getAsFile: () => null })),
      ...this.fileItems.map((item) => ({
        kind: 'file',
        type: item.type,
        getAsFile: () => item.file ?? null,
        ...(item.entry !== undefined ? { webkitGetAsEntry: () => item.entry } : {}),
      })),
    ] as unknown as DataTransferItemList;
  }

  get files() {
    return this.fileItems.flatMap((item) => (item.file ? [item.file] : [])) as unknown as FileList;
  }

  addFile(file: File | null, entry?: unknown, type = file?.type ?? '') {
    this.fileItems.push({ file, entry, type });
  }

  clearData(type?: string) {
    if (type) this.data.delete(type);
    else this.data.clear();
  }

  getData(type: string) {
    return this.data.get(type) ?? '';
  }

  setData(type: string, value: string) {
    this.data.set(type, value);
  }
}

export function asDataTransfer(transfer: MockDataTransfer) {
  return transfer as unknown as DataTransfer;
}

/** Mocks layout so drag events and keyboard targets get stable coordinates. */
export function mockRects(width = 100, height = 50) {
  return vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () =>
      ({
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        width,
        height,
        right: width,
        bottom: height,
        toJSON() {},
      }) as DOMRect,
  );
}

export function assertiveAnnouncements() {
  return [...document.querySelectorAll('[data-live-announcer] [aria-live="assertive"] > div')].map(
    (node) => node.textContent,
  );
}

export function describedBy(element: Element) {
  const id = element.getAttribute('aria-describedby');
  return id ? (document.getElementById(id)?.textContent ?? null) : null;
}

/** A legacy FileSystemDirectoryEntry whose reader returns entries in pages. */
export function directoryEntry(name: string, pages: unknown[][]) {
  return {
    isFile: false,
    isDirectory: true,
    name,
    createReader() {
      let index = 0;
      return {
        readEntries(resolve: (entries: unknown[]) => void) {
          resolve(pages[index++] ?? []);
        },
      };
    },
  };
}

export function fileEntry(file: File) {
  return {
    isFile: true,
    isDirectory: false,
    name: file.name,
    file(resolve: (file: File) => void) {
      resolve(file);
    },
  };
}
