import { afterEach, describe, expect, it, vi } from 'vitest';
import { askTab } from './tab-status';
import type { SendToTab } from './tab-status';

afterEach(() => {
  vi.useRealTimers();
});

describe('askTab', () => {
  it('asks the tab who it is and returns its answer', async () => {
    const send = vi.fn<SendToTab>(async () => ({
      gmailAccount: 'me@gmail.com',
      sentAvailable: true,
    }));
    expect(await askTab(send, 7)).toEqual({ gmailAccount: 'me@gmail.com', sentAvailable: true });
    expect(send).toHaveBeenCalledWith(7, { type: 'ehlo/who' });
  });

  it('accepts a tab that does not know its account yet', async () => {
    const send = async (): Promise<unknown> => ({ gmailAccount: null, sentAvailable: false });
    expect(await askTab(send, 7)).toEqual({ gmailAccount: null, sentAvailable: false });
  });

  it('treats a tab with no working ehlo in it as not answering', async () => {
    const send = async (): Promise<unknown> => {
      throw new Error('Could not establish connection. Receiving end does not exist.');
    };
    expect(await askTab(send, 7)).toBeNull();
  });

  it.each([undefined, null, 'yes', {}, { gmailAccount: 5, sentAvailable: true }])(
    'treats the answer %j as not answering',
    async (answer) => {
      expect(await askTab(async () => answer, 7)).toBeNull();
    },
  );

  it('gives up on a tab that never answers', async () => {
    vi.useFakeTimers();
    const asked = askTab(() => new Promise(() => undefined), 7, 1_000);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await asked).toBeNull();
  });
});
