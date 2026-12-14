export type ProviderName = 'resend';

export interface Connection {
  id: string;
  provider: ProviderName;
  label: string;
  apiKey: string;
}

export interface Identity {
  id: string;
  gmailAccount: string;
  address: string;
  displayName: string;
  replyTo: string | null;
  isDefault: boolean;
  connectionId: string;
  color: string;
  // Cleaned HTML. Absent on an address saved before signatures existed.
  signatureHtml?: string | null;
}

export interface ComposeIdentity extends Identity {
  providerLabel: string;
  ready: boolean;
}

export interface GmailAlias {
  address: string;
  name: string;
}

export interface Settings {
  undoSeconds: number;
  blindCopy: boolean;
}

export interface TestOutcome {
  at: number;
  ok: boolean;
  text: string;
}

export interface Contact {
  name: string;
  address: string;
}

export interface InlineImage {
  contentId: string;
  blobUrl: string;
  filename: string;
  contentType: string;
  base64: string;
}

export interface AttachmentRef {
  filename: string;
  url: string;
}

export interface Draft {
  draftId: string | null;
  to: Contact[];
  cc: Contact[];
  bcc: Contact[];
  subject: string;
  bodyHtml: string;
  quotedHtml: string;
  inlineImages: InlineImage[];
  attachments: AttachmentRef[];
  pendingUploads: number;
}

export interface ReplyContext {
  messageId: string;
  inReplyTo: string | null;
  references: string | null;
}

export interface OutgoingAttachment {
  filename: string;
  contentType: string;
  base64: string;
  contentId: string | null;
}

export interface OutgoingMessage {
  from: string;
  to: string[];
  cc: string[];
  bcc: string[];
  replyTo: string | null;
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
  attachments: OutgoingAttachment[];
}

export type SendFailureKind =
  | 'auth'
  | 'domain'
  | 'rejected'
  | 'rate_limited'
  | 'network'
  | 'too_large'
  | 'attachment_read'
  | 'invalid_draft'
  | 'not_configured';

export interface SendFailure {
  ok: false;
  kind: SendFailureKind;
  detail: string;
}

export type SendResult = { ok: true; providerId: string } | SendFailure;

export interface SendPayload {
  draft: Draft;
  identityId: string;
  gmailAccount: string;
  reply: ReplyContext | null;
  idempotencyKey: string;
}

export interface ComposeConfig {
  identities: ComposeIdentity[];
  settings: Settings;
  dismissedNudges: string[];
  // Signatures Gmail has been seen to use for this account. They come from Gmail's page and are
  // only ever compared, never written into a page.
  gmailSignatures: string[];
}
