import { normalizeSettings } from '../settings/schema';
import type { Settings } from '../types';

// An emptied seconds field means "the usual", not zero: zero removes the time to cancel a send.
export function settingsFromForm(undoSecondsEntered: string, blindCopy: boolean): Settings {
  const entered = undoSecondsEntered.trim();
  return normalizeSettings({
    undoSeconds: entered === '' ? undefined : Number(entered),
    blindCopy,
  });
}
