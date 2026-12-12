import type { KeyValueArea } from '../settings/store';

export function memoryArea(initial: Record<string, unknown> = {}): KeyValueArea {
  const data: Record<string, unknown> = { ...initial };
  return {
    async get(keys) {
      return Object.fromEntries(keys.filter((key) => key in data).map((key) => [key, data[key]]));
    },
    async set(items) {
      Object.assign(data, items);
    },
  };
}
