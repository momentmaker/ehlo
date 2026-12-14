import { describe, expect, it } from 'vitest';
import type { Connection, Identity } from '../types';
import { buildPanel } from './panel-model';
import type { PanelInput } from './panel-model';

const NOW = Date.UTC(2026, 11, 13);
const KEY: Connection = { id: 'c1', provider: 'resend', label: 'one.example', apiKey: 're_1' };

function identity(id: string, gmailAccount: string, address: string): Identity {
  return {
    id,
    gmailAccount,
    address,
    displayName: 'Me',
    replyTo: null,
    isDefault: false,
    connectionId: 'c1',
    color: '#1a73e8',
  };
}

const MINE = identity('i1', 'me@gmail.com', 'me@one.example');
const OTHERS = identity('i2', 'other@gmail.com', 'other@two.example');
const ON_GMAIL = {
  id: 5,
  isGmail: true,
  reply: { gmailAccount: 'me@gmail.com', sentAvailable: true },
};
const ELSEWHERE = { id: 6, isGmail: false, reply: null };

function input(overrides: Partial<PanelInput> = {}): PanelInput {
  return {
    tab: ON_GMAIL,
    identities: [MINE, OTHERS],
    connections: [KEY],
    lastTests: {},
    domainChecks: {},
    aliases: {},
    now: NOW,
    ...overrides,
  };
}

describe('buildPanel', () => {
  it('lists the addresses of the Gmail account in front, each with its health', () => {
    const panel = buildPanel(input({ lastTests: { i1: { at: NOW, ok: true, text: 'Sent' } } }));
    expect(panel.account).toBe('me@gmail.com');
    expect(panel.groups.map((group) => group.gmailAccount)).toEqual(['me@gmail.com']);
    expect(panel.groups[0]?.rows.map((row) => [row.identity.id, row.chip.label])).toEqual([
      ['i1', 'ready'],
    ]);
    expect(panel.needsReload).toBe(false);
    expect(panel.firstRun).toBe(false);
    expect(panel.showSent).toBe(true);
  });

  it('lists every account when the tab in front is not Gmail', () => {
    const panel = buildPanel(input({ tab: ELSEWHERE }));
    expect(panel.account).toBeNull();
    expect(panel.groups.map((group) => group.gmailAccount)).toEqual([
      'me@gmail.com',
      'other@gmail.com',
    ]);
    expect(panel.needsReload).toBe(false);
    expect(panel.showSent).toBe(false);
  });

  it('asks for a reload when a Gmail tab does not answer, and still lists everything', () => {
    const panel = buildPanel(input({ tab: { id: 5, isGmail: true, reply: null } }));
    expect(panel.needsReload).toBe(true);
    expect(panel.groups).toHaveLength(2);
    expect(panel.showSent).toBe(false);
  });

  it('lists every account while a Gmail tab does not know its account yet', () => {
    const tab = { id: 5, isGmail: true, reply: { gmailAccount: null, sentAvailable: false } };
    const panel = buildPanel(input({ tab }));
    expect(panel.needsReload).toBe(false);
    expect(panel.groups).toHaveLength(2);
  });

  it('includes the aliases Gmail still sends for the account in front', () => {
    const panel = buildPanel(
      input({ aliases: { 'me@gmail.com': [{ address: 'old@three.example', name: 'Old' }] } }),
    );
    expect(panel.groups[0]?.awaiting).toEqual([{ address: 'old@three.example', name: 'Old' }]);
  });

  it('has nothing to list for an account ehlo knows nothing about', () => {
    const tab = {
      id: 5,
      isGmail: true,
      reply: { gmailAccount: 'new@gmail.com', sentAvailable: false },
    };
    const panel = buildPanel(input({ tab }));
    expect(panel.account).toBe('new@gmail.com');
    expect(panel.groups).toEqual([]);
    expect(panel.firstRun).toBe(false);
  });

  it('is a first run when no address exists at all', () => {
    const panel = buildPanel(input({ identities: [] }));
    expect(panel.firstRun).toBe(true);
  });

  it('shows a missing DNS record ahead of "ready"', () => {
    const panel = buildPanel(
      input({
        lastTests: { i1: { at: NOW, ok: true, text: 'Sent' } },
        domainChecks: {
          i1: {
            at: NOW,
            domain: 'one.example',
            lines: [
              {
                key: 'dmarc',
                label: 'DMARC',
                state: 'missing',
                name: 'n',
                advice: 'a',
                answered: true,
              },
            ],
          },
        },
      }),
    );
    expect(panel.groups[0]?.rows[0]?.chip).toEqual({ label: 'no DMARC', level: 'warn' });
  });
});
