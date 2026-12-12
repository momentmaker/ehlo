import { describe, expect, it } from 'vitest';
import { draftWith } from '../testing/fixtures';
import type { Contact } from '../types';
import { MAX_RECIPIENTS, validateDraft } from './validate-draft';

const ready = { hasApiKey: true, alreadySent: false, blindCopy: true };

function contacts(count: number): Contact[] {
  return Array.from({ length: count }, (_, index) => ({
    name: '',
    address: `person${index}@example.org`,
  }));
}

describe('validateDraft', () => {
  it('accepts a ready draft', () => {
    expect(validateDraft(draftWith(), ready)).toBeNull();
  });

  it('requires a Resend key', () => {
    expect(validateDraft(draftWith(), { ...ready, hasApiKey: false })?.kind).toBe('no_api_key');
  });

  it('requires a recipient in To', () => {
    const draft = draftWith({ to: [], bcc: contacts(1) });
    expect(validateDraft(draft, ready)?.kind).toBe('no_recipients');
  });

  it('counts the blind copy toward the recipient limit', () => {
    const draft = draftWith({ to: contacts(MAX_RECIPIENTS) });
    expect(validateDraft(draft, ready)?.kind).toBe('too_many_recipients');
    expect(validateDraft(draft, { ...ready, blindCopy: false })).toBeNull();
  });

  it('counts Cc and Bcc toward the recipient limit', () => {
    const draft = draftWith({ to: contacts(20), cc: contacts(20), bcc: contacts(11) });
    expect(validateDraft(draft, { ...ready, blindCopy: false })?.kind).toBe('too_many_recipients');
  });

  it('waits for uploads to finish', () => {
    expect(validateDraft(draftWith({ pendingUploads: 1 }), ready)?.kind).toBe('uploading');
  });

  it('flags a draft that was already sent', () => {
    expect(validateDraft(draftWith(), { ...ready, alreadySent: true })).toEqual({
      kind: 'already_sent',
      message: 'This draft was already sent through ehlo.',
    });
  });

  it('says the address or its key is no longer set up, as the send failure does', () => {
    expect(validateDraft(draftWith(), { ...ready, hasApiKey: false })?.message).toBe(
      "This address or its key is no longer set up in ehlo's options.",
    );
  });
});
