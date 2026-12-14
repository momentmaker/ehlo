import { describe, expect, it, vi } from 'vitest';
import { answerTabRequest } from './tab-requests';

function place(available: boolean) {
  return { update: () => undefined, available: () => available, open: vi.fn<() => void>() };
}

describe('answerTabRequest', () => {
  it('says which account the tab is on and whether copies can be shown', () => {
    const page = { gmailAccount: () => 'me@gmail.com', sentPlace: () => place(true) };
    expect(answerTabRequest({ type: 'ehlo/who' }, page)).toEqual({
      gmailAccount: 'me@gmail.com',
      sentAvailable: true,
    });
  });

  it('answers before Gmail has said who is signed in', () => {
    const page = { gmailAccount: () => null, sentPlace: () => null };
    expect(answerTabRequest({ type: 'ehlo/who' }, page)).toEqual({
      gmailAccount: null,
      sentAvailable: false,
    });
  });

  it('opens the copies when asked to', () => {
    const sent = place(true);
    const page = { gmailAccount: () => 'me@gmail.com', sentPlace: () => sent };
    expect(answerTabRequest({ type: 'ehlo/show-sent' }, page)).not.toBeNull();
    expect(sent.open).toHaveBeenCalledTimes(1);
  });

  it('leaves other messages to whoever they are for', () => {
    const sent = place(true);
    const page = { gmailAccount: () => 'me@gmail.com', sentPlace: () => sent };
    expect(answerTabRequest({ type: 'something-else' }, page)).toBeNull();
    expect(answerTabRequest(undefined, page)).toBeNull();
    expect(sent.open).not.toHaveBeenCalled();
  });
});
