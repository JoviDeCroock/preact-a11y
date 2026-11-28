/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

import { useLayoutEffect, useState } from 'preact/hooks';

let descriptionId = 0;
const descriptionNodes = new Map<string, { refCount: number; element: HTMLElement }>();

/** Shares one hidden description node per message and returns `aria-describedby` for it. */
export function useDescription(description?: string): { 'aria-describedby'?: string } {
  const [id, setId] = useState<string | undefined>(() =>
    description ? descriptionNodes.get(description)?.element.id : undefined,
  );

  useLayoutEffect(() => {
    if (!description || typeof document === 'undefined') return;
    let entry = descriptionNodes.get(description);
    if (!entry) {
      const element = document.createElement('div');
      element.id = `preact-a11y-description-${descriptionId++}`;
      element.style.display = 'none';
      element.textContent = description;
      document.body.append(element);
      entry = { refCount: 0, element };
      descriptionNodes.set(description, entry);
    }
    setId(entry.element.id);
    entry.refCount++;
    const current = entry;
    return () => {
      if (--current.refCount === 0) {
        current.element.remove();
        descriptionNodes.delete(description);
      }
    };
  }, [description]);

  return { 'aria-describedby': description ? id : undefined };
}
