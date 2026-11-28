/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

export interface DragItem {
  [type: string]: string;
}

export interface TextDropItem {
  kind: 'text';
  types: Set<string>;
  getText(type: string): Promise<string>;
}

export interface FileDropItem {
  kind: 'file';
  name: string;
  type: string;
  getText(): Promise<string>;
  getFile(): Promise<File>;
}

export interface DirectoryDropItem {
  kind: 'directory';
  name: string;
  getEntries(): AsyncIterable<DropItem>;
}

export type DropItem = TextDropItem | FileDropItem | DirectoryDropItem;

export type DropOperation = 'copy' | 'move' | 'link' | 'cancel';

export interface DragStartEvent {
  type: 'dragstart';
  x: number;
  y: number;
}

export interface DragMoveEvent {
  type: 'dragmove';
  x: number;
  y: number;
}

export interface DragEndEvent {
  type: 'dragend';
  x: number;
  y: number;
  dropOperation: DropOperation;
}

export const CUSTOM_DRAG_TYPE = 'application/vnd.preact-a11y.items+json';
/** React Aria's multi-item mime type, read for interoperability with React Aria drag sources. */
export const REACT_ARIA_DRAG_TYPE = 'application/vnd.react-aria.items+json';
export const GENERIC_TYPE = 'application/octet-stream';

function isDataTransfer(value: unknown): value is DataTransfer {
  return (
    typeof value === 'object' &&
    value !== null &&
    'types' in value &&
    typeof (value as { getData?: unknown }).getData === 'function'
  );
}

/** The set of data types in a drag, with wildcard (`image/*`, `*\/*`) and directory matching. */
export class DragTypes {
  readonly types: Set<string>;
  private includesUnknownTypes = false;

  /** Accepts explicit type names, or a native DataTransfer whose items are inspected. */
  constructor(types: Iterable<string> | DataTransfer) {
    if (!isDataTransfer(types)) {
      this.types = new Set(types);
      return;
    }
    this.types = new Set();
    let hasFiles = false;
    const items = Array.from(types.items ?? []);
    for (const item of items) {
      if (item.type === CUSTOM_DRAG_TYPE || item.type === REACT_ARIA_DRAG_TYPE) continue;
      if (item.kind === 'file') hasFiles = true;
      // Files with unknown extensions are exposed with an empty type; this may also be a directory.
      this.types.add(item.type || GENERIC_TYPE);
    }
    const nativeTypes = Array.from(types.types ?? []);
    if (!items.length) {
      for (const type of nativeTypes) {
        if (type !== CUSTOM_DRAG_TYPE && type !== REACT_ARIA_DRAG_TYPE && type !== 'Files')
          this.types.add(type);
      }
    }
    // Safari exposes "Files" without item types during dragover, so any requested type may match.
    this.includesUnknownTypes = !hasFiles && nativeTypes.includes('Files');
  }

  has(
    type: string | typeof DIRECTORY_DRAG_TYPE | Array<string | typeof DIRECTORY_DRAG_TYPE>,
  ): boolean {
    if (Array.isArray(type)) return type.some((value) => this.has(value));
    if (this.includesUnknownTypes) return true;
    if (type === DIRECTORY_DRAG_TYPE)
      return this.types.has(GENERIC_TYPE) || this.types.has('Files');
    if (type === '*/*') return true;
    if (typeof type !== 'string') return false;
    if (type.endsWith('/*')) {
      const prefix = type.slice(0, -1);
      return [...this.types].some((value) => value.startsWith(prefix));
    }
    return this.types.has(type);
  }
}

export interface DropEventBase {
  x: number;
  y: number;
  dropOperation: DropOperation;
  types: DragTypes;
}

export interface DropEnterEvent extends DropEventBase {
  type: 'dropenter';
}

export interface DropMoveEvent extends DropEventBase {
  type: 'dropmove';
}

export interface DropActivateEvent extends DropEventBase {
  type: 'dropactivate';
}

export interface DropExitEvent extends DropEventBase {
  type: 'dropexit';
}

export interface DropEvent extends DropEventBase {
  type: 'drop';
  items: DropItem[];
}

export const DIRECTORY_DRAG_TYPE = Symbol('directory');

export function isTextDropItem(item: DropItem): item is TextDropItem {
  return item.kind === 'text';
}

export function isFileDropItem(item: DropItem): item is FileDropItem {
  return item.kind === 'file';
}

export function isDirectoryDropItem(item: DropItem): item is DirectoryDropItem {
  return item.kind === 'directory';
}
