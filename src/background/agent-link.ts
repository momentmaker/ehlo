import type { AgentReply, FromExtension } from '../batch/bridge';

// The part of a chrome.runtime.Port this uses.
export interface HostPort {
  postMessage(message: FromExtension): void;
  disconnect(): void;
  onMessage: { addListener(listener: (message: unknown) => void): void };
  onDisconnect: { addListener(listener: () => void): void };
}

export type LinkState =
  | 'off'
  // Chrome has given the permission, but this worker was started without it.
  | 'needs-restart'
  | 'connecting'
  | 'connected'
  // `ehlo setup` has not been run.
  | 'no-command'
  // `ehlo setup` was run for another copy of the extension.
  | 'other-copy'
  | 'lost';

export interface LinkDeps {
  // Turned on in the options, and allowed by Chrome.
  wanted(): Promise<boolean>;
  // Null when this worker cannot reach programs outside the browser.
  connector(): (() => HostPort) | null;
  whyDisconnected(): string;
  hello(): Promise<{ instance: string; version: string }>;
  answer(request: unknown): Promise<AgentReply>;
  later(run: () => void, ms: number): void;
}

const RETRY_AFTER_MS = [1_000, 5_000, 30_000];

const FAILED: ReadonlySet<LinkState> = new Set(['no-command', 'other-copy', 'lost']);

function stateFor(reason: string): LinkState {
  if (/not found/i.test(reason)) return 'no-command';
  if (/forbidden/i.test(reason)) return 'other-copy';
  return 'lost';
}

export interface AgentLink {
  // Opens or closes the connection, whichever the options ask for.
  sync(): Promise<LinkState>;
  close(): void;
  state(): LinkState;
}

export function createAgentLink(deps: LinkDeps): AgentLink {
  let port: HostPort | null = null;
  let state: LinkState = 'off';
  let tries = 0;

  function listen(opened: HostPort): void {
    opened.onMessage.addListener((message) => {
      if (port !== opened) return;
      const { kind, id, request } = message as { kind?: unknown; id?: unknown; request?: unknown };
      if (kind === 'ready') {
        state = 'connected';
        tries = 0;
      }
      if (kind !== 'request' || typeof id !== 'number') return;
      deps
        .answer(request)
        .catch((error: unknown): AgentReply => ({ ok: false, error: String(error) }))
        .then((reply) => {
          if (port === opened) opened.postMessage({ kind: 'reply', id, reply });
        })
        .catch((error: unknown) => console.warn('ehlo: could not answer the command', error));
    });
    opened.onDisconnect.addListener(() => {
      const reason = deps.whyDisconnected();
      if (port !== opened) return;
      port = null;
      state = stateFor(reason);
      const wait = RETRY_AFTER_MS[tries];
      if (state !== 'lost' || wait === undefined) return;
      tries += 1;
      deps.later(() => void sync(), wait);
    });
  }

  // Chrome leaves an open connection open when the permission is taken away, so ehlo hangs up.
  function close(): void {
    const open = port;
    port = null;
    state = 'off';
    tries = 0;
    open?.disconnect();
  }

  async function sync(): Promise<LinkState> {
    if (!(await deps.wanted())) {
      close();
      return state;
    }
    if (port !== null) return state;
    const connect = deps.connector();
    if (connect === null) {
      state = 'needs-restart';
      return state;
    }
    const greeting = await deps.hello();
    // Another call may have connected while this one waited.
    if (port !== null) return state;
    port = connect();
    // The options ask every few seconds, and each time this tries again. What was wrong the last
    // time has to stay readable until a try gets through.
    if (!FAILED.has(state)) state = 'connecting';
    listen(port);
    port.postMessage({ kind: 'hello', ...greeting });
    return state;
  }

  return { sync, close, state: (): LinkState => state };
}
