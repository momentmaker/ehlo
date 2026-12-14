import type { BackgroundReply, BackgroundRequest } from '../background/protocol';
import { ExtensionGoneError } from '../send/extension-gone';
import type { SetupRequest } from '../settings/setup-link';
import type { ComposeConfig, GmailAlias, SendPayload, SendResult } from '../types';

export type SendToBackground = (request: BackgroundRequest) => Promise<BackgroundReply | undefined>;

export interface BackgroundClient {
  loadConfig(gmailAccount: string): Promise<ComposeConfig>;
  wasDraftSent(draftId: string): Promise<boolean>;
  send(payload: SendPayload): Promise<SendResult>;
  readIk(): Promise<string | null>;
  rememberFrom(draftId: string, address: string): Promise<void>;
  recallFrom(draftId: string): Promise<string | null>;
  openSetup(request: SetupRequest): Promise<void>;
  reportAliases(gmailAccount: string, aliases: GmailAlias[]): Promise<void>;
  reportSignature(gmailAccount: string, address: string, html: string): Promise<void>;
  dismissNudge(key: string): Promise<void>;
  hello(): Promise<void>;
}

export function createBackgroundClient(
  sendToBackground: SendToBackground,
  onContextLost: () => void,
): BackgroundClient {
  async function ask<T>(request: BackgroundRequest): Promise<T> {
    let reply: BackgroundReply | undefined;
    try {
      reply = await sendToBackground(request);
    } catch (error) {
      if (/context invalidated/i.test(String(error))) {
        onContextLost();
        throw new ExtensionGoneError();
      }
      throw error;
    }
    if (reply === undefined) throw new Error('ehlo did not answer');
    if (reply.status === 'error') throw new Error(reply.error);
    return reply.value as T;
  }

  return {
    loadConfig: (gmailAccount) => ask({ type: 'ehlo/get-compose-config', gmailAccount }),
    wasDraftSent: (draftId) => ask({ type: 'ehlo/was-draft-sent', draftId }),
    send: (payload) => ask({ type: 'ehlo/send', payload }),
    readIk: () => ask({ type: 'ehlo/read-ik' }),
    rememberFrom: (draftId, address) => ask({ type: 'ehlo/remember-from', draftId, address }),
    recallFrom: (draftId) => ask({ type: 'ehlo/recall-from', draftId }),
    openSetup: (request) => ask({ type: 'ehlo/open-setup', ...request }),
    reportAliases: (gmailAccount, aliases) =>
      ask({ type: 'ehlo/report-aliases', gmailAccount, aliases }),
    reportSignature: (gmailAccount, address, html) =>
      ask({ type: 'ehlo/report-signature', gmailAccount, address, html }),
    dismissNudge: (key) => ask({ type: 'ehlo/dismiss-nudge', key }),
    hello: () => ask({ type: 'ehlo/hello' }),
  };
}
