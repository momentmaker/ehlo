import { describe, expect, it } from 'vitest';
import {
  DEFAULT_AGENT_SETTINGS,
  normalizeAgentSettings,
  TERMINAL_WINDOW_MS,
  terminalIsOpen,
} from './agent-settings';

describe('normalizeAgentSettings', () => {
  it.each([undefined, null, 'on', {}])('is off when nothing usable is stored (%j)', (stored) => {
    expect(normalizeAgentSettings(stored)).toEqual(DEFAULT_AGENT_SETTINGS);
  });

  it('keeps the pause and the limit within what makes sense', () => {
    expect(normalizeAgentSettings({ pauseSeconds: 0, dailyLimit: 0 })).toMatchObject({
      pauseSeconds: 5,
      dailyLimit: 1,
    });
    expect(normalizeAgentSettings({ pauseSeconds: 1e9, dailyLimit: 1e9 })).toMatchObject({
      pauseSeconds: 3600,
      dailyLimit: 10_000,
    });
  });
});

describe('terminalIsOpen', () => {
  const on = { ...DEFAULT_AGENT_SETTINGS, enabled: true, terminalUntil: 1_000_000 };

  it('is open until its time and closed from then on', () => {
    expect(terminalIsOpen(on, 999_999)).toBe(true);
    expect(terminalIsOpen(on, 1_000_000)).toBe(false);
  });

  it('is closed while agents are turned off', () => {
    expect(terminalIsOpen({ ...on, enabled: false }, 1)).toBe(false);
  });

  it('is closed when the clock was moved back past the hour it was given', () => {
    expect(terminalIsOpen({ ...on, terminalUntil: 1 + TERMINAL_WINDOW_MS }, 0)).toBe(false);
  });
});
