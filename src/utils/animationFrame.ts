/**
 * Animation-frame helpers that degrade to timers when `requestAnimationFrame` is unavailable
 * (server rendering, workers, or test environments that have already been torn down).
 */
export function requestFrame(callback: () => void): number {
  if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(callback);
  return setTimeout(callback, 16) as unknown as number;
}

export function cancelFrame(handle: number | undefined): void {
  if (handle === undefined) return;
  if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(handle);
  else clearTimeout(handle);
}
