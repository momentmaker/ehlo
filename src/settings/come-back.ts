import type { KeyValueArea } from './store';

const KEY = 'optionsComeBack';

// Restarting ehlo closes its own pages, the one with the button included.
export async function askToComeBack(area: KeyValueArea): Promise<void> {
  await area.set({ [KEY]: true });
}

export async function comeBack(area: KeyValueArea, open: () => Promise<void>): Promise<void> {
  if ((await area.get([KEY]))[KEY] !== true) return;
  await area.set({ [KEY]: false });
  await open();
}
