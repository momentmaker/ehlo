import { describe, expect, it } from 'vitest';
import { INBOXSDK_APP_ID } from './inboxsdk-app-id';

async function sha1Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

describe('InboxSDK app ID', () => {
  it('passes the check InboxSDK runs locally, so Gmail shows no warning banner', async () => {
    const match = /^sdk_(.{5,15})_([0-9a-f]{10})$/.exec(INBOXSDK_APP_ID);
    expect(match).not.toBeNull();
    expect((await sha1Hex(match?.[1] ?? '')).slice(0, 10)).toBe(match?.[2]);
  });
});
