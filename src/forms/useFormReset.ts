/*
 * Portions adapted from React Aria (`useFormReset`), Copyright 2023 Adobe, licensed under the
 * Apache License 2.0. Modified for Preact by preact-a11y contributors.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { RefObject } from '../preactTypes';

type FormElement = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/**
 * Restores `initialValue` when the element's parent `<form>` is reset. The component re-renders
 * after the reset even when the value is unchanged, so Preact re-syncs the DOM property that the
 * native reset algorithm overwrote.
 */
export function useFormReset<T>(
  ref: RefObject<FormElement | null> | undefined,
  initialValue: T,
  onReset: (value: T) => void,
): void {
  const [, forceRender] = useState(0);
  const latest = useRef({ initialValue, onReset });
  useLayoutEffect(() => {
    latest.current = { initialValue, onReset };
  });

  useEffect(() => {
    const form = ref?.current?.form;
    if (!form) return;
    const handleReset = () => {
      latest.current.onReset(latest.current.initialValue);
      forceRender((count) => count + 1);
    };
    form.addEventListener('reset', handleReset);
    return () => form.removeEventListener('reset', handleReset);
  }, [ref]);
}
