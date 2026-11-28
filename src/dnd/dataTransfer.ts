/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

/* oxlint-disable no-await-in-loop -- directory readers are paginated and must be consumed serially */
import {
  CUSTOM_DRAG_TYPE,
  GENERIC_TYPE,
  REACT_ARIA_DRAG_TYPE,
  type DirectoryDropItem,
  type DragItem,
  type DropItem,
  type DropOperation,
  type FileDropItem,
  type TextDropItem,
} from './types';

export { CUSTOM_DRAG_TYPE, GENERIC_TYPE };

const NATIVE_TEXT_TYPES = /* @__PURE__ */ new Set(['text/plain', 'text/html', 'text/uri-list']);

/**
 * Serializes drag items. Native types carry the first item (or all items joined by newlines for
 * text formats); multiple items or representations are also stored as JSON under a custom type.
 */
export function writeToDataTransfer(dataTransfer: DataTransfer, items: DragItem[]) {
  const grouped = new Map<string, string[]>();
  let needsCustomData = false;
  for (const item of items) {
    const types = Object.keys(item);
    if (types.length > 1) needsCustomData = true;
    for (const type of types) {
      const values = grouped.get(type) ?? [];
      if (values.length) needsCustomData = true;
      values.push(item[type]!);
      grouped.set(type, values);
    }
  }

  for (const [type, values] of grouped) {
    dataTransfer.setData(type, NATIVE_TEXT_TYPES.has(type) ? values.join('\n') : values[0]!);
  }
  if (needsCustomData) dataTransfer.setData(CUSTOM_DRAG_TYPE, JSON.stringify(items));
}

function textItem(item: Record<string, string>): TextDropItem {
  return {
    kind: 'text',
    types: new Set(Object.keys(item)),
    getText: (type) => Promise.resolve(item[type] ?? ''),
  };
}

export function dragItemsToDropItems(items: DragItem[]): TextDropItem[] {
  return items.map(textItem);
}

export function getDragTypes(items: DragItem[]) {
  return new Set(items.flatMap((item) => Object.keys(item)));
}

function blobToString(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') return blob.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(reader.result as string));
    reader.addEventListener('error', reject);
    reader.readAsText(blob);
  });
}

function fileItem(file: File): FileDropItem {
  return {
    kind: 'file',
    name: file.name,
    type: file.type || GENERIC_TYPE,
    getText: () => blobToString(file),
    getFile: () => Promise.resolve(file),
  };
}

interface LegacyFileEntry {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  file?(success: (file: File) => void, failure: (error: DOMException) => void): void;
  createReader?(): {
    readEntries(
      success: (entries: LegacyFileEntry[]) => void,
      failure: (error: DOMException) => void,
    ): void;
  };
}

function entryFile(entry: LegacyFileEntry) {
  return new Promise<File>((resolve, reject) => {
    if (!entry.file) reject(new Error('File entry cannot be read'));
    else entry.file(resolve, reject);
  });
}

function directoryItem(entry: LegacyFileEntry): DirectoryDropItem {
  return {
    kind: 'directory',
    name: entry.name,
    async *getEntries() {
      const reader = entry.createReader?.();
      if (!reader) return;
      // readEntries must be called until it returns an empty batch.
      while (true) {
        const entries = await new Promise<LegacyFileEntry[]>((resolve, reject) =>
          reader.readEntries(resolve, reject),
        );
        if (!entries.length) return;
        for (const child of entries) {
          if (child.isDirectory) yield directoryItem(child);
          else if (child.isFile) yield fileItem(await entryFile(child));
        }
      }
    },
  };
}

function readCustomItems(dataTransfer: DataTransfer, types: string[]): TextDropItem[] | null {
  for (const type of [CUSTOM_DRAG_TYPE, REACT_ARIA_DRAG_TYPE]) {
    if (!types.includes(type)) continue;
    try {
      const parsed = JSON.parse(dataTransfer.getData(type)) as unknown;
      if (Array.isArray(parsed)) return parsed.map((item) => textItem(item));
    } catch {
      // Fall through to native formats when another application supplies malformed custom data.
    }
  }
  return null;
}

/** Reads native drag or clipboard data into drop items (text, files, and directories). */
export function readFromDataTransfer(dataTransfer: DataTransfer | null | undefined): DropItem[] {
  if (!dataTransfer) return [];
  const types = Array.from(dataTransfer.types ?? []);
  const custom = readCustomItems(dataTransfer, types);
  if (custom) return custom;

  const result: DropItem[] = [];
  const text = new Map<string, string>();
  const items = Array.from(dataTransfer.items ?? []);
  for (const item of items) {
    if (item.kind === 'string') {
      if (item.type === CUSTOM_DRAG_TYPE || item.type === REACT_ARIA_DRAG_TYPE) continue;
      // Data must be read synchronously: the DataTransfer is cleared after the event handler.
      text.set(item.type || GENERIC_TYPE, dataTransfer.getData(item.type));
      continue;
    }
    if (item.kind !== 'file') continue;
    const getEntry = (
      item as DataTransferItem & { webkitGetAsEntry?: () => LegacyFileEntry | null }
    ).webkitGetAsEntry;
    if (typeof getEntry === 'function') {
      const entry = getEntry.call(item);
      // Firefox may expose a phantom image item whose entry is null; ignore it.
      if (!entry) continue;
      if (entry.isDirectory) {
        result.push(directoryItem(entry));
        continue;
      }
    }
    const file = item.getAsFile();
    if (file) result.push(fileItem(file));
  }

  if (!items.length) {
    for (const type of types) {
      if (type !== 'Files' && type !== CUSTOM_DRAG_TYPE && type !== REACT_ARIA_DRAG_TYPE)
        text.set(type, dataTransfer.getData(type));
    }
    for (const file of Array.from(dataTransfer.files ?? [])) result.push(fileItem(file));
  }
  // All string items are representations of a single item.
  if (text.size) {
    result.push({
      kind: 'text',
      types: new Set(text.keys()),
      getText: (type) => Promise.resolve(text.get(type) ?? ''),
    });
  }
  return result;
}

/** Maps between DropOperation names and native effect values. */
export function effectAllowedFor(
  operations: readonly DropOperation[],
): DataTransfer['effectAllowed'] {
  const allowed = new Set(operations);
  const copy = allowed.has('copy');
  const move = allowed.has('move');
  const link = allowed.has('link');
  if (copy && move && link) return 'all';
  if (copy && move) return 'copyMove';
  if (copy && link) return 'copyLink';
  if (move && link) return 'linkMove';
  if (copy) return 'copy';
  if (move) return 'move';
  if (link) return 'link';
  return 'none';
}

/** Returns allowed operations for an effectAllowed value, in React Aria's move/copy/link order. */
export function operationsForEffectAllowed(
  effect: DataTransfer['effectAllowed'] | undefined,
): DropOperation[] {
  if (!effect || effect === 'none') return [];
  const all = effect === 'all' || effect === 'uninitialized';
  const lower = effect.toLowerCase();
  const result: DropOperation[] = [];
  if (all || lower.includes('move')) result.push('move');
  if (all || lower.includes('copy')) result.push('copy');
  if (all || lower.includes('link')) result.push('link');
  return result;
}

export function dropOperationForEffect(
  effect: DataTransfer['dropEffect'] | undefined,
): DropOperation {
  return effect === 'copy' || effect === 'move' || effect === 'link' ? effect : 'cancel';
}

// Native drag state shared between useDrag and useDrop. Some browsers report an incorrect
// dropEffect in dragend, or the wrong effectAllowed during dragover, so the hooks share the values
// they negotiated.
let globalDropEffect: DataTransfer['dropEffect'] | undefined;
let globalAllowedOperations: DropOperation[] | undefined;

export function setGlobalDropEffect(effect: DataTransfer['dropEffect'] | undefined) {
  globalDropEffect = effect;
}

export function getGlobalDropEffect() {
  return globalDropEffect;
}

export function setGlobalAllowedOperations(operations: DropOperation[] | undefined) {
  globalAllowedOperations = operations;
}

export function getGlobalAllowedOperations() {
  return globalAllowedOperations;
}
