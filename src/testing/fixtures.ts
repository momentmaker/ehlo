import type { Draft, Identity } from '../types';

export const GMAIL = 'me@gmail.com';

export const WORK: Identity = {
  id: 'id-work',
  gmailAccount: GMAIL,
  address: 'me@example.com',
  displayName: 'Me Example',
  replyTo: null,
  isDefault: false,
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
