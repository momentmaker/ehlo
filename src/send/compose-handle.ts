import type { Draft, GmailAlias, ReplyContext } from '../types';
import type { FromEntry } from './from-entries';

export interface OverlayState {
  text: string;
  onCancel: (() => void) | null;
  // The color of the address being sent from.
  color?: string;
  // Present while the undo time runs.
  countdown?: { total: number; remaining: number };
}

export interface ErrorAction {
  label: string;
  run: () => void;
}

export interface SendRequest {
  kind: 'send' | 'schedule';
  cancel(): void;
}

export interface SendingAsCue {
  address: string;
  name: string;
  via: string;
  color: string;
}

export interface FromHandlers {
  onChange(address: string): void;
  onSetup(address: string): void;
}

export class DraftReadError extends Error {
  constructor(readonly part: string) {
    super(`Could not read ${part}`);
  }
}

// The signatures that are not the user's own writing.
export interface KnownSignatures {
  // The signatures of this account's ehlo addresses.
  ehlo: string[];
  // Signatures Gmail has been seen to put in a message for this account.
  gmail: string[];
}

// Every promise returned here must settle. An implementation puts its own time limit on
// anything that waits on Gmail or the network and rejects with DraftReadError when it runs out.
export interface ComposeHandle {
  isReply(): boolean;
  originalRecipients(): Promise<string[]>;
  readDraft(): Promise<Draft>;
  replyContext(): Promise<ReplyContext>;
  // The handler must call request.cancel() synchronously to stop Gmail's own send.
  onSendRequested(handler: (request: SendRequest) => void): void;
  showFromControl(entries: FromEntry[], selected: string, handlers: FromHandlers): void;
  gmailFromChoices(): GmailAlias[];
  gmailFrom(): string;
  // False when Gmail does not offer the address.
  setGmailFrom(address: string): boolean;
  onGmailFromChanged(handler: (address: string) => void): void;
  showSendingAs(cue: SendingAsCue | null): void;
  // Tells the window which signatures it may replace. Call it before setSignature.
  knowSignatures(known: KnownSignatures): void;
  // Puts a signature in the message; null puts back what was there before ehlo changed it.
  // A signature the user has edited is left alone. Never throws.
  setSignature(html: string | null): void;
  showOverlay(overlay: OverlayState | null): void;
  showError(message: string, actions: ErrorAction[]): void;
  clearError(): void;
  // Sends through Gmail without raising a send request.
  sendWithGmail(): void;
  discardAndClose(): void;
  onClosed(handler: () => void): void;
}
