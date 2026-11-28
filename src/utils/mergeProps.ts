import { mergeRefs } from './mergeRefs';

// Preact attaches handlers by name. Most use camelCase (`onClick`), but a few DOM events have no
// camelCase form Preact can resolve on every version, so they are written lowercase.
const EVENT_HANDLER =
  /^on(?:[A-Z]|composition(?:start|end)$|focus(?:in|out)$|pointer(?:enter|leave)$|mouse(?:enter|leave)$)/;

/**
 * Merges prop objects. Event handlers are chained, `className`s are joined, `style` objects are
 * merged, refs are combined, and for all other props the last defined value wins.
 */
export function mergeProps<T extends object>(...sources: Array<T | null | undefined>): T {
  const result: Record<string, unknown> = {};

  for (const source of sources) {
    if (!source) continue;
    for (const key in source) {
      const left = result[key];
      const right = (source as Record<string, unknown>)[key];

      if (EVENT_HANDLER.test(key) && typeof left === 'function' && typeof right === 'function') {
        result[key] = (...args: unknown[]) => {
          left(...args);
          right(...args);
        };
      } else if (key === 'className' && left && right) {
        result[key] = `${left} ${right}`;
      } else if (key === 'style' && typeof left === 'object' && typeof right === 'object') {
        result[key] = { ...left, ...right };
      } else if (key === 'ref' && left && right && left !== right) {
        result[key] = mergeRefs(left as never, right as never);
      } else if (right !== undefined) {
        result[key] = right;
      }
    }
  }

  return result as T;
}
