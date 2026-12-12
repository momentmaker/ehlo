import type { KeyValueArea } from './store';

export const chromeLocalArea: KeyValueArea = {
  get: (keys) => chrome.storage.local.get(keys),
  set: (items) => chrome.storage.local.set(items),
};
