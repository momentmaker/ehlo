import { describe, expect, it } from 'vitest';
import { WORK } from '../testing/fixtures';
import type { SendFailureKind } from '../types';
import { describeFailure } from './failure-text';

function text(kind: SendFailureKind, detail = ''): string {
  return describeFailure({ ok: false, kind, detail }, WORK);
}

describe('describeFailure', () => {
  it('explains a rejected key', () => {
    expect(text('auth')).toBe("Resend rejected the API key. Check it in ehlo's options.");
  });

  it('names the unverified domain', () => {
    expect(text('domain')).toBe('Resend says example.com is not verified for sending.');
  });

  it("passes on Resend's own reason for a rejection", () => {
    expect(text('rejected', 'Invalid `to` field.')).toBe(
      'Resend rejected the message: Invalid `to` field.',
    );
  });

  it('explains a rate limit', () => {
    expect(text('rate_limited')).toBe("Resend's sending limit was reached. Try again shortly.");
  });

  it('explains a network failure', () => {
    expect(text('network')).toBe(
      'Could not reach Resend. Nothing was sent as far as ehlo can tell.',
    );
  });

  it('explains the size limit', () => {
    expect(text('too_large')).toBe('Attachments total more than 25 MB, so nothing was sent.');
  });

  it('explains a failed attachment download', () => {
    expect(text('attachment_read', 'Gmail answered 404 for a.pdf')).toBe(
      'ehlo could not download an attachment from Gmail, so nothing was sent. Gmail answered 404 for a.pdf',
    );
  });

  it('explains a draft that could not be assembled', () => {
    expect(text('invalid_draft', 'Bad image.')).toBe(
      'ehlo could not assemble this message, so nothing was sent. Bad image.',
    );
  });

  it('explains missing configuration', () => {
    expect(text('not_configured')).toBe(
      "This address or the Resend key is no longer set up in ehlo's options.",
    );
  });
});
