import { describe, expect, it } from 'vitest';
import { WORK } from '../testing/fixtures';
import { buildTestMessage } from './test-message';

describe('buildTestMessage', () => {
  it('sends from the identity to its own Gmail account', () => {
    const message = buildTestMessage(WORK);
    expect(message.from).toBe('Me Example <me@example.com>');
    expect(message.to).toEqual(['me@gmail.com']);
    expect(message.cc).toEqual([]);
    expect(message.bcc).toEqual([]);
  });

  it('names the sending address in the subject and both bodies', () => {
    const message = buildTestMessage(WORK);
    expect(message.subject).toBe('ehlo test message');
    expect(message.html).toContain('me@example.com');
    expect(message.text).toContain('me@example.com');
  });

  it('carries the reply-to address', () => {
    expect(buildTestMessage({ ...WORK, replyTo: 'help@example.com' }).replyTo).toBe(
      'help@example.com',
    );
  });
});
