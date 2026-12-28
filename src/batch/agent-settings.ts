export interface AgentSettings {
  enabled: boolean;
  // The addresses the command may send from.
  identityIds: string[];
  pauseSeconds: number;
  dailyLimit: number;
  // Until when a batch may be sent from the terminal without review. Null when it may not.
  terminalUntil: number | null;
}

export const MIN_PAUSE_SECONDS = 5;
export const MAX_PAUSE_SECONDS = 3600;
export const MAX_DAILY_LIMIT = 10_000;
export const TERMINAL_WINDOW_MS = 60 * 60 * 1000;

export const DEFAULT_AGENT_SETTINGS: AgentSettings = {
  enabled: false,
  identityIds: [],
  pauseSeconds: 30,
  // Leaves some of the 100 a day of Resend's free plan for ordinary mail.
  dailyLimit: 80,
  terminalUntil: null,
};

function whole(value: unknown, usual: number, least: number, most: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return usual;
  return Math.min(most, Math.max(least, Math.round(value)));
}

export function normalizeAgentSettings(input: unknown): AgentSettings {
  const given = (typeof input === 'object' && input !== null ? input : {}) as Record<
    string,
    unknown
  >;
  const usual = DEFAULT_AGENT_SETTINGS;
  return {
    enabled: given.enabled === true,
    identityIds: Array.isArray(given.identityIds)
      ? given.identityIds.filter((id): id is string => typeof id === 'string')
      : [],
    pauseSeconds: whole(
      given.pauseSeconds,
      usual.pauseSeconds,
      MIN_PAUSE_SECONDS,
      MAX_PAUSE_SECONDS,
    ),
    dailyLimit: whole(given.dailyLimit, usual.dailyLimit, 1, MAX_DAILY_LIMIT),
    terminalUntil: typeof given.terminalUntil === 'number' ? given.terminalUntil : null,
  };
}

export function terminalIsOpen(settings: AgentSettings, now: number): boolean {
  return (
    settings.enabled &&
    settings.terminalUntil !== null &&
    now < settings.terminalUntil &&
    // A clock that was moved back must not leave the switch on for longer than it says.
    settings.terminalUntil - now <= TERMINAL_WINDOW_MS
  );
}
