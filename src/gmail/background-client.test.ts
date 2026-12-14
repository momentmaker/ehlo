import { describe, expect, it, vi } from 'vitest';
import type { BackgroundReply, BackgroundRequest } from '../background/protocol';
import { ExtensionGoneError } from '../send/extension-gone';
import { createBackgroundClient } from './background-client';

function setup(answer: (request: BackgroundRequest) => Promise<BackgroundReply | undefined>) {
  const sendToBackground = vi.fn(answer);
  const onContextLost = vi.fn();
  return {
    sendToBackground,
    onContextLost,
    client: createBackgroundClient(sendToBackground, onContextLost),
  };
}

describe('background client', () => {
  it('asks for the compose config of an account', async () => {
    const config = {
      identities: [],
      settings: { undoSeconds: 5, blindCopy: true },
      dismissedNudges: [],
      gmailSignatures: [],
    };
    const { client, sendToBackground } = setup(async () => ({ status: 'ok', value: config }));
    expect(await client.loadConfig('me@gmail.com')).toEqual(config);
    expect(sendToBackground).toHaveBeenCalledWith({
      type: 'ehlo/get-compose-config',
      gmailAccount: 'me@gmail.com',
    });
  });

  it('asks whether a draft was sent', async () => {
    const { client, sendToBackground } = setup(async () => ({ status: 'ok', value: true }));
    expect(await client.wasDraftSent('msg-a:r1')).toBe(true);
    expect(sendToBackground).toHaveBeenCalledWith({
      type: 'ehlo/was-draft-sent',
      draftId: 'msg-a:r1',
    });
  });

  it('asks for the account key', async () => {
    const { client, sendToBackground } = setup(async () => ({ status: 'ok', value: 'abc123' }));
    expect(await client.readIk()).toBe('abc123');
    expect(sendToBackground).toHaveBeenCalledWith({ type: 'ehlo/read-ik' });
  });

  it('stores and asks for the From address chosen for a draft', async () => {
    const { client, sendToBackground } = setup(async () => ({
      status: 'ok',
      value: 'me@example.com',
    }));
    await client.rememberFrom('msg-a:r1', 'me@example.com');
    expect(sendToBackground).toHaveBeenLastCalledWith({
      type: 'ehlo/remember-from',
      draftId: 'msg-a:r1',
      address: 'me@example.com',
    });
    expect(await client.recallFrom('msg-a:r1')).toBe('me@example.com');
    expect(sendToBackground).toHaveBeenLastCalledWith({
      type: 'ehlo/recall-from',
      draftId: 'msg-a:r1',
    });
  });

  it('turns an error reply into a failure', async () => {
    const { client, onContextLost } = setup(async () => ({ status: 'error', error: 'boom' }));
    await expect(client.readIk()).rejects.toThrow('boom');
    expect(onContextLost).not.toHaveBeenCalled();
  });

  it('fails when nothing answered', async () => {
    const { client } = setup(async () => undefined);
    await expect(client.readIk()).rejects.toThrow('did not answer');
  });

  it('reports that the extension was reloaded under the page', async () => {
    const { client, onContextLost } = setup(async () => {
      throw new Error('Extension context invalidated.');
    });
    await expect(client.readIk()).rejects.toBeInstanceOf(ExtensionGoneError);
    expect(onContextLost).toHaveBeenCalledTimes(1);
  });

  it('does not blame a reload for another kind of failure', async () => {
    const { client, onContextLost } = setup(async () => {
      throw new Error('The message port closed before a response was received.');
    });
    await expect(client.readIk()).rejects.toThrow('message port');
    expect(onContextLost).not.toHaveBeenCalled();
  });

  it('asks to open the options for an alias', async () => {
    const { client, sendToBackground } = setup(async () => ({ status: 'ok', value: undefined }));
    await client.openSetup({
      gmailAccount: 'me@gmail.com',
      address: 'old@elsewhere.org',
      name: 'Me',
    });
    expect(sendToBackground).toHaveBeenCalledWith({
      type: 'ehlo/open-setup',
      gmailAccount: 'me@gmail.com',
      address: 'old@elsewhere.org',
      name: 'Me',
    });
  });

  it('reports a signature Gmail uses', async () => {
    const { client, sendToBackground } = setup(async () => ({ status: 'ok', value: undefined }));
    await client.reportSignature('me@gmail.com', 'old@elsewhere.org', '<div>Old</div>');
    expect(sendToBackground).toHaveBeenLastCalledWith({
      type: 'ehlo/report-signature',
      gmailAccount: 'me@gmail.com',
      address: 'old@elsewhere.org',
      html: '<div>Old</div>',
    });
  });

  it('reports aliases and dismissed nudges', async () => {
    const { client, sendToBackground } = setup(async () => ({ status: 'ok', value: undefined }));
    await client.reportAliases('me@gmail.com', [{ address: 'a@example.com', name: 'A' }]);
    expect(sendToBackground).toHaveBeenLastCalledWith({
      type: 'ehlo/report-aliases',
      gmailAccount: 'me@gmail.com',
      aliases: [{ address: 'a@example.com', name: 'A' }],
    });
    await client.dismissNudge('k');
    expect(sendToBackground).toHaveBeenLastCalledWith({ type: 'ehlo/dismiss-nudge', key: 'k' });
  });

  it('says hello', async () => {
    const { client, sendToBackground } = setup(async () => ({ status: 'ok', value: undefined }));
    await client.hello();
    expect(sendToBackground).toHaveBeenCalledWith({ type: 'ehlo/hello' });
  });
});
