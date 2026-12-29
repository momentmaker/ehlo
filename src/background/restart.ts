import type { KeyValueArea } from '../settings/store';

const KEY = 'optionsComeBack';
const ON_ITS_WAY = 'A message is on its way to Resend. Try again when it has been sent.';

export interface Restart {
  // Resolves when this start of the worker has done what an earlier restart left for it.
  started: Promise<void>;
  // For work that a restart must not cut off.
  during<T>(work: () => Promise<T>): Promise<T>;
  // Resolves to the reason when ehlo cannot restart now.
  now(): Promise<string | null>;
}

export function createRestart(deps: {
  area: KeyValueArea;
  openOptions(): Promise<void>;
  reload(): void;
}): Restart {
  const { area } = deps;
  let underway = 0;

  // A restart closes ehlo's own pages, the one with the button included.
  async function comeBack(): Promise<void> {
    if ((await area.get([KEY]))[KEY] !== true) return;
    await area.set({ [KEY]: false });
    await deps.openOptions();
  }

  const started = comeBack();

  return {
    started,
    async during(work) {
      underway += 1;
      try {
        return await work();
      } finally {
        underway -= 1;
      }
    },
    async now() {
      // The press may be what woke this worker. It must not take the note for the next one.
      await started.catch(() => undefined);
      await area.set({ [KEY]: true });
      if (underway > 0) {
        await area.set({ [KEY]: false });
        return ON_ITS_WAY;
      }
      deps.reload();
      return null;
    },
  };
}
