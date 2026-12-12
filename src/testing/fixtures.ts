import type { ComposeIdentity, Connection, Draft } from '../types';

export const GMAIL = 'me@gmail.com';

export const CONNECTION: Connection = {
  id: 'c1',
  provider: 'resend',
  label: 'Resend',
  apiKey: 're_test_key',
};

export const WORK: ComposeIdentity = {
  id: 'id-work',
  gmailAccount: GMAIL,
  address: 'me@example.com',
  displayName: 'Me Example',
  replyTo: null,
  isDefault: false,
  connectionId: CONNECTION.id,
  color: '#1a73e8',
  providerLabel: 'Resend',
  ready: true,
};

export function draftWith(overrides: Partial<Draft> = {}): Draft {
  return {
    draftId: 'r1',
    to: [{ name: 'Bob', address: 'bob@example.org' }],
    cc: [],
    bcc: [],
    subject: 'Hello',
    bodyHtml: '<div>Hi Bob</div>',
    quotedHtml: '',
    inlineImages: [],
    attachments: [],
    pendingUploads: 0,
    ...overrides,
  };
}
