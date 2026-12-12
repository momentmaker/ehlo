import type { Draft, ReplyContext } from '../types';

export interface FromOption {
  address: string;
  label: string;
}

export interface OverlayState {
  text: string;
  onCancel: (() => void) | null;
}

export interface ErrorAction {
  label: string;
  run: () => void;
}

export interface SendRequest {
  kind: 'send' | 'schedule';
  cancel(): void;
}

export class DraftReadError extends Error {
  constructor(readonly part: string) {
    super(`Could not read ${part}`);
  }
}

export interface ComposeHandle {
  isReply(): boolean;
  originalRecipients(): Promise<string[]>;
  readDraft(): Promise<Draft>;
  replyContext(): Promise<ReplyContext>;
  // The handler must call request.cancel() synchronously to stop Gmail's own send.
  onSendRequested(handler: (request: SendRequest) => void): void;
  showFromControl(
    options: FromOption[],
    selected: string,
    onChange: (address: string) => void,
  ): void;
  showOverlay(overlay: OverlayState | null): void;
  showError(message: string, actions: ErrorAction[]): void;
  clearError(): void;
  // Sends through Gmail without raising a send request.
  sendWithGmail(): void;
  discardAndClose(): void;
  onClosed(handler: () => void): void;
}
