import type { BatchView } from './record';
import type { BatchProposal } from './types';

// What the command and the extension say to each other. Both are built from this file, and
// neither takes the other's word for the shape of what arrives.

export const HOST_NAME = 'com.orchurate.ehlo';
export const STORE_EXTENSION_ID = 'inbkimnoaijaphbghaplhkanjdbeenbp';

export type AgentRequest =
  | { type: 'addresses' }
  | { type: 'review'; batch: BatchProposal }
  | { type: 'test'; batch: BatchProposal }
  | { type: 'send'; batch: BatchProposal }
  | { type: 'status'; id: string }
  | { type: 'stop'; id: string };

export type AgentReply = { ok: true; value: unknown } | { ok: false; error: string };

export interface AddressesValue {
  addresses: { address: string; name: string }[];
  // Whether each message also counts a copy to the person's own Gmail.
  copies: boolean;
  leftToday: number;
  dailyLimit: number;
  pauseSeconds: number;
  terminal: boolean;
}

// The answer to a batch that was taken.
export interface HandedOver extends BatchView {
  // Whether its page could be shown to the person.
  opened: boolean;
}

export type FromExtension =
  | { kind: 'hello'; instance: string; version: string }
  | { kind: 'reply'; id: number; reply: AgentReply };

export type FromHost =
  { kind: 'ready'; version: string } | { kind: 'request'; id: number; request: unknown };
