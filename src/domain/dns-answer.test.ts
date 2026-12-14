import { describe, expect, it } from 'vitest';
import { readTxtAnswer } from './dns-answer';

const TXT = 16;
const CNAME = 5;

describe('readTxtAnswer', () => {
  it('returns the TXT records of an answer', () => {
    const body = {
      Status: 0,
      Answer: [{ name: '_dmarc.example.com.', type: TXT, TTL: 300, data: 'v=DMARC1; p=none;' }],
    };
    expect(readTxtAnswer(body)).toEqual(['v=DMARC1; p=none;']);
  });

  it('removes the quotes some answers come in', () => {
    const body = { Status: 0, Answer: [{ type: TXT, data: '"v=DMARC1; p=none;"' }] };
    expect(readTxtAnswer(body)).toEqual(['v=DMARC1; p=none;']);
  });

  it('joins a record that was split into several strings', () => {
    const body = { Status: 0, Answer: [{ type: TXT, data: '"p=MIGfMA0G" "CSqGSIb3"' }] };
    expect(readTxtAnswer(body)).toEqual(['p=MIGfMA0GCSqGSIb3']);
  });

  it('reads through an alias to the TXT record at its end', () => {
    const body = {
      Status: 0,
      Answer: [
        { name: 'send.example.com.', type: CNAME, data: 'send.forge.rmta.net.' },
        { name: 'send.forge.rmta.net.', type: TXT, data: '"v=spf1 ip4:192.0.2.1 ~all"' },
      ],
    };
    expect(readTxtAnswer(body)).toEqual(['v=spf1 ip4:192.0.2.1 ~all']);
  });

  it('is empty when the name does not exist', () => {
    expect(readTxtAnswer({ Status: 3 })).toEqual([]);
  });

  it('is empty when the name exists without TXT records', () => {
    expect(readTxtAnswer({ Status: 0 })).toEqual([]);
  });

  it.each([{ Status: 2 }, { Status: 5 }, {}, { Answer: [] }, null, 'text'])(
    'has no answer for %j',
    (body) => {
      expect(readTxtAnswer(body)).toBeNull();
    },
  );

  it('skips entries it cannot read', () => {
    const body = {
      Status: 0,
      Answer: [null, { type: TXT }, { type: TXT, data: 5 }, { type: TXT, data: 'kept' }],
    };
    expect(readTxtAnswer(body)).toEqual(['kept']);
  });
});
