import { describe, expect, it, vi } from 'vitest';
import { draftWith, GMAIL, WORK } from '../testing/fixtures';
import type {
  ComposeConfig,
  Draft,
  GmailAlias,
  ReplyContext,
  SendPayload,
  SendResult,
} from '../types';
import { DraftReadError } from './compose-handle';
import type {
  ComposeHandle,
  ErrorAction,
  KnownSignatures,
  OverlayState,
  SendingAsCue,
  SendRequest,
} from './compose-handle';
import type { FromEntry } from './from-entries';
import { ExtensionGoneError } from './extension-gone';
import { createSendFlow } from './send-flow';
import type { PageNotice } from './send-flow';

const GMAIL_INSTEAD = `Send through Gmail as ${GMAIL} instead`;

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolver) => {
    resolve = resolver;
  });
  return { promise, resolve };
}

function fakeCompose() {
  const state = {
    isReply: false,
    loadOriginalRecipients: async (): Promise<string[]> => [],
    readDraft: async (): Promise<Draft> => draftWith(),
    replyContext: async (): Promise<ReplyContext> => ({
      messageId: '<orig@x>',
      inReplyTo: null,
      references: null,
    }),
    fromControl: null as {
      entries: FromEntry[];
      selected: string;
      onChange: (address: string) => void;
      onSetup: (address: string) => void;
    } | null,
    overlay: null as OverlayState | null,
    error: null as { message: string; actions: ErrorAction[] } | null,
    gmailSends: 0,
    discards: 0,
    sendHandler: null as ((request: SendRequest) => void) | null,
    closedHandler: null as (() => void) | null,
    gmailAliases: [] as GmailAlias[],
    gmailFrom: GMAIL,
    gmailAcceptsFromChange: true,
    gmailFromRequests: [] as string[],
    gmailFromHandler: null as ((address: string) => void) | null,
    sendingAs: null as SendingAsCue | null,
    known: null as KnownSignatures | null,
    // Undefined until the flow asks for one. Null is "put back what was there".
    signature: undefined as string | null | undefined,
    order: [] as string[],
  };

  const handle: ComposeHandle = {
    isReply: () => state.isReply,
    originalRecipients: () => state.loadOriginalRecipients(),
    readDraft: () => state.readDraft(),
    replyContext: () => state.replyContext(),
    onSendRequested: (handler) => {
      state.sendHandler = handler;
    },
    showFromControl: (entries, selected, handlers) => {
      state.fromControl = { entries, selected, ...handlers };
    },
    showOverlay: (overlay) => {
      state.overlay = overlay;
    },
    showError: (message, actions) => {
      state.error = { message, actions };
    },
    clearError: () => {
      state.error = null;
    },
    sendWithGmail: () => {
      state.gmailSends += 1;
    },
    discardAndClose: () => {
      state.discards += 1;
    },
    onClosed: (handler) => {
      state.closedHandler = handler;
    },
    gmailFromChoices: () => state.gmailAliases,
    gmailFrom: () => state.gmailFrom,
    setGmailFrom: (address) => {
      state.order.push('from');
      state.gmailFromRequests.push(address);
      if (!state.gmailAcceptsFromChange) return false;
      state.gmailFrom = address;
      return true;
    },
    onGmailFromChanged: (handler) => {
      state.gmailFromHandler = handler;
    },
    showSendingAs: (cue) => {
      state.sendingAs = cue;
    },
    knowSignatures: (known) => {
      state.known = known;
      state.order.push('know');
    },
    setSignature: (html) => {
      state.signature = html;
      state.order.push('signature');
    },
  };

  return { state, handle };
}

type FakeCompose = ReturnType<typeof fakeCompose>;

function manualCountdown() {
  const started: {
    seconds: number;
    onTick: (remaining: number) => void;
    onDone: () => void;
    canceled: boolean;
  }[] = [];
  return {
    started,
    start(seconds: number, onTick: (remaining: number) => void, onDone: () => void) {
      const entry = { seconds, onTick, onDone, canceled: false };
      started.push(entry);
      return {
        cancel: () => {
          entry.canceled = true;
        },
      };
    },
    finish() {
      const last = started[started.length - 1];
      if (last && !last.canceled) last.onDone();
    },
  };
}

interface SetupOptions {
  config?: Partial<ComposeConfig>;
  prepare?: (compose: FakeCompose) => void;
  alreadySent?: boolean;
  wasDraftSent?: () => Promise<boolean>;
  loadConfig?: () => Promise<ComposeConfig>;
  rememberedFrom?: string;
  recallFrom?: () => Promise<string | null>;
}

const DEFAULT_CONFIG: ComposeConfig = {
  identities: [WORK],
  settings: { undoSeconds: 5, blindCopy: true },
  dismissedNudges: [],
  gmailSignatures: [],
};

function build(options: SetupOptions = {}) {
  const compose = fakeCompose();
  options.prepare?.(compose);
  const countdown = manualCountdown();
  const send = vi.fn<(payload: SendPayload) => Promise<SendResult>>(async () => ({
    ok: true,
    providerId: 're_1',
  }));
  const config: ComposeConfig = { ...DEFAULT_CONFIG, ...options.config };
  const rememberFrom = vi.fn<(address: string) => void>();
  const notify = vi.fn<(notice: PageNotice) => void>();
  const openSetup = vi.fn<(alias: { address: string; name: string }) => void>();
  let keysMinted = 0;
  const flow = createSendFlow({
    compose: compose.handle,
    gmailAccount: GMAIL,
    loadConfig: options.loadConfig ?? (async () => config),
    wasDraftSent: options.wasDraftSent ?? (async () => options.alreadySent ?? false),
    send,
    startCountdown: countdown.start,
    newIdempotencyKey: () => {
      keysMinted += 1;
      return `key-${keysMinted}`;
    },
    recallFrom: options.recallFrom ?? (async () => options.rememberedFrom ?? null),
    rememberFrom,
    notify,
    now: () => Date.UTC(2026, 11, 12),
    openSetup,
  });
  return { compose, countdown, send, flow, rememberFrom, notify, openSetup };
}

async function setup(options: SetupOptions = {}) {
  const built = build(options);
  await built.flow.start();
  await settle();
  return built;
}

function pressSend(compose: FakeCompose, kind: SendRequest['kind'] = 'send') {
  const request = { kind, cancel: vi.fn() };
  compose.state.sendHandler?.(request);
  return request;
}

function chooseFrom(compose: FakeCompose, address: string) {
  compose.state.fromControl?.onChange(address);
}

function runAction(compose: FakeCompose, label: string) {
  const action = compose.state.error?.actions.find((candidate) => candidate.label === label);
  if (!action) throw new Error(`No "${label}" action on the current error`);
  action.run();
}

async function sendAsWork(options: SetupOptions = {}) {
  const built = await setup(options);
  chooseFrom(built.compose, WORK.address);
  const request = pressSend(built.compose);
  await settle();
  return { ...built, request };
}

describe('From control', () => {
  it('offers the Gmail address and each identity, with Gmail selected', async () => {
    const { compose } = await setup();
    expect(compose.state.fromControl?.entries.map((entry) => entry.address)).toEqual([
      GMAIL,
      WORK.address,
    ]);
    expect(compose.state.fromControl?.selected).toBe(GMAIL);
  });

  it('preselects the default identity', async () => {
    const { compose } = await setup({ config: { identities: [{ ...WORK, isDefault: true }] } });
    expect(compose.state.fromControl?.selected).toBe(WORK.address);
  });

  it('preselects the identity a conversation was sent to', async () => {
    const { compose } = await setup({
      prepare: (fake) => {
        fake.state.isReply = true;
        fake.state.loadOriginalRecipients = async () => ['ME@example.com'];
      },
    });
    expect(compose.state.fromControl?.selected).toBe(WORK.address);
  });

  it('keeps a manual choice when the original recipients arrive late', async () => {
    const recipients = deferred<string[]>();
    const { compose } = await setup({
      prepare: (fake) => {
        fake.state.loadOriginalRecipients = () => recipients.promise;
      },
    });
    chooseFrom(compose, GMAIL);
    recipients.resolve([WORK.address]);
    await settle();
    expect(compose.state.fromControl?.selected).toBe(GMAIL);
  });

  it('does not read the original message when the account has no identities', async () => {
    const loadOriginalRecipients = vi.fn(async (): Promise<string[]> => []);
    await setup({
      config: { identities: [] },
      prepare: (fake) => {
        fake.state.isReply = true;
        fake.state.loadOriginalRecipients = loadOriginalRecipients;
      },
    });
    expect(loadOriginalRecipients).not.toHaveBeenCalled();
  });

  it('is not shown when the account has no identities', async () => {
    const { compose } = await setup({ config: { identities: [] } });
    expect(compose.state.fromControl).toBeNull();
  });
});

describe('sending from the Gmail address', () => {
  it('leaves the send to Gmail', async () => {
    const { compose, send } = await setup();
    const request = pressSend(compose);
    await settle();
    expect(request.cancel).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('asks first on a conversation that was sent to an identity', async () => {
    const { compose } = await setup({
      prepare: (fake) => {
        fake.state.isReply = true;
        fake.state.loadOriginalRecipients = async () => [WORK.address];
      },
    });
    chooseFrom(compose, GMAIL);
    const request = pressSend(compose);
    expect(request.cancel).toHaveBeenCalledTimes(1);
    expect(compose.state.error?.message).toBe(
      'This conversation was sent to me@example.com. Send from Gmail anyway?',
    );

    runAction(compose, 'Send from Gmail');
    expect(compose.state.gmailSends).toBe(1);
    expect(compose.state.error).toBeNull();
  });

  it('leaves a scheduled send alone', async () => {
    const { compose } = await setup({
      prepare: (fake) => {
        fake.state.loadOriginalRecipients = async () => [WORK.address];
      },
    });
    chooseFrom(compose, GMAIL);
    expect(pressSend(compose, 'schedule').cancel).not.toHaveBeenCalled();
  });
});

describe('sending from a custom address', () => {
  it('blocks Gmail, waits out the undo window, sends, then discards the draft', async () => {
    const { compose, countdown, send, request } = await sendAsWork();
    expect(request.cancel).toHaveBeenCalledTimes(1);
    expect(compose.state.overlay?.text).toBe('Sending as me@example.com in 5s');
    expect(send).not.toHaveBeenCalled();

    countdown.finish();
    await settle();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0]).toEqual({
      draft: draftWith(),
      identityId: 'id-work',
      gmailAccount: GMAIL,
      reply: null,
      idempotencyKey: 'key-1',
    });
    expect(compose.state.discards).toBe(1);
    expect(compose.state.overlay).toBeNull();
  });

  it('updates the overlay as the countdown ticks', async () => {
    const { compose, countdown } = await sendAsWork();
    countdown.started[0]?.onTick(3);
    expect(compose.state.overlay?.text).toBe('Sending as me@example.com in 3s');
  });

  it('sends nothing when the user cancels, and can send again afterward', async () => {
    const { compose, countdown, send } = await sendAsWork();
    compose.state.overlay?.onCancel?.();
    countdown.finish();
    await settle();
    expect(send).not.toHaveBeenCalled();
    expect(compose.state.overlay).toBeNull();
    expect(compose.state.discards).toBe(0);

    pressSend(compose);
    await settle();
    expect(countdown.started).toHaveLength(2);
  });

  it('sends nothing when the compose window closes during the undo window', async () => {
    const { compose, countdown, send } = await sendAsWork();
    compose.state.closedHandler?.();
    expect(countdown.started[0]?.canceled).toBe(true);
    countdown.finish();
    await settle();
    expect(send).not.toHaveBeenCalled();
  });

  it('sends nothing when the compose window closes while the draft is being read', async () => {
    const draft = deferred<Draft>();
    const { compose, countdown, send } = await setup({
      prepare: (fake) => {
        fake.state.readDraft = () => draft.promise;
      },
    });
    chooseFrom(compose, WORK.address);
    pressSend(compose);
    compose.state.closedHandler?.();
    draft.resolve(draftWith());
    await settle();
    expect(countdown.started).toHaveLength(0);
    expect(send).not.toHaveBeenCalled();
  });

  it('skips the undo window when it is set to zero', async () => {
    const { countdown, send } = await sendAsWork({
      config: { settings: { undoSeconds: 0, blindCopy: true } },
    });
    expect(countdown.started).toHaveLength(0);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('ignores a second Send while one is in progress', async () => {
    const { compose, countdown, send } = await sendAsWork();
    const second = pressSend(compose);
    expect(second.cancel).toHaveBeenCalledTimes(1);
    countdown.finish();
    await settle();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('includes the threading headers on a reply', async () => {
    const { countdown, send } = await sendAsWork({
      prepare: (fake) => {
        fake.state.isReply = true;
      },
    });
    countdown.finish();
    await settle();
    expect(send.mock.calls[0]?.[0].reply).toEqual({
      messageId: '<orig@x>',
      inReplyTo: null,
      references: null,
    });
  });

  it('refuses Schedule send', async () => {
    const { compose, countdown, send } = await setup();
    chooseFrom(compose, WORK.address);
    const request = pressSend(compose, 'schedule');
    await settle();
    expect(request.cancel).toHaveBeenCalledTimes(1);
    expect(compose.state.error?.message).toContain('Schedule send is not supported');
    expect(countdown.started).toHaveLength(0);
    expect(send).not.toHaveBeenCalled();
  });
});

describe('problems before sending', () => {
  it('names the part that could not be read and offers Gmail instead', async () => {
    const { compose, send } = await sendAsWork({
      prepare: (fake) => {
        fake.state.readDraft = async () => {
          throw new DraftReadError('an attachment');
        };
      },
    });
    expect(compose.state.error?.message).toBe(
      'ehlo could not read an attachment, so nothing was sent.',
    );
    expect(send).not.toHaveBeenCalled();

    runAction(compose, GMAIL_INSTEAD);
    expect(compose.state.gmailSends).toBe(1);
  });

  it('offers to send without threading when the original headers cannot be read', async () => {
    const { compose, countdown, send } = await sendAsWork({
      prepare: (fake) => {
        fake.state.isReply = true;
        fake.state.replyContext = async () => {
          throw new DraftReadError('the original message');
        };
      },
    });
    expect(compose.state.error?.actions.map((action) => action.label)).toEqual([
      'Send without threading',
      GMAIL_INSTEAD,
    ]);

    runAction(compose, 'Send without threading');
    await settle();
    countdown.finish();
    await settle();
    expect(send.mock.calls[0]?.[0].reply).toBeNull();
  });

  it('asks before sending a draft that was already sent', async () => {
    const { compose, countdown } = await sendAsWork({ alreadySent: true });
    expect(compose.state.error?.message).toBe('This draft was already sent through ehlo.');
    expect(countdown.started).toHaveLength(0);

    runAction(compose, 'Send again');
    await settle();
    expect(countdown.started).toHaveLength(1);
  });

  it('stops when the address has no key', async () => {
    const { compose, countdown } = await sendAsWork({
      config: { identities: [{ ...WORK, ready: false }] },
    });
    expect(compose.state.error?.message).toContain('no longer set up');
    expect(countdown.started).toHaveLength(0);
  });
});

describe('problems while sending', () => {
  it('keeps the draft and explains when Resend rejects the key', async () => {
    const { compose, countdown, send } = await sendAsWork();
    send.mockResolvedValueOnce({ ok: false, kind: 'auth', detail: 'Missing API Key' });
    countdown.finish();
    await settle();
    expect(compose.state.error).toEqual({
      message: "Resend rejected the API key. Check it in ehlo's options.",
      actions: [],
    });
    expect(compose.state.overlay).toBeNull();
    expect(compose.state.discards).toBe(0);
  });

  it('retries a network failure with the same payload and idempotency key', async () => {
    const { compose, countdown, send } = await sendAsWork();
    send.mockResolvedValueOnce({ ok: false, kind: 'network', detail: 'offline' });
    countdown.finish();
    await settle();

    runAction(compose, 'Retry');
    await settle();
    countdown.finish();
    await settle();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]?.[0]).toEqual(send.mock.calls[0]?.[0]);
    expect(compose.state.discards).toBe(1);
  });

  it('retry sends what is on screen, not the earlier snapshot', async () => {
    const { compose, countdown, send } = await sendAsWork();
    send.mockResolvedValueOnce({ ok: false, kind: 'network', detail: 'offline' });
    countdown.finish();
    await settle();

    compose.state.readDraft = async () => draftWith({ subject: 'Edited after the failure' });
    runAction(compose, 'Retry');
    await settle();
    countdown.finish();
    await settle();
    expect(send.mock.calls[1]?.[0].draft.subject).toBe('Edited after the failure');
  });

  it('reuses the key when Send is pressed again after a network failure', async () => {
    const { compose, countdown, send } = await sendAsWork();
    send.mockResolvedValueOnce({ ok: false, kind: 'network', detail: 'offline' });
    countdown.finish();
    await settle();

    pressSend(compose);
    await settle();
    countdown.finish();
    await settle();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]?.[0].idempotencyKey).toBe(send.mock.calls[0]?.[0].idempotencyKey);
  });

  it('uses a new key when the draft changed after a network failure', async () => {
    const { compose, countdown, send } = await sendAsWork();
    send.mockResolvedValueOnce({ ok: false, kind: 'network', detail: 'offline' });
    countdown.finish();
    await settle();

    compose.state.readDraft = async () => draftWith({ subject: 'Edited after the failure' });
    pressSend(compose);
    await settle();
    countdown.finish();
    await settle();
    expect(send.mock.calls[1]?.[0].idempotencyKey).not.toBe(send.mock.calls[0]?.[0].idempotencyKey);
  });

  it('uses a new key after a definite rejection', async () => {
    const { compose, countdown, send } = await sendAsWork();
    send.mockResolvedValueOnce({ ok: false, kind: 'rejected', detail: 'Invalid `to`.' });
    countdown.finish();
    await settle();

    pressSend(compose);
    await settle();
    countdown.finish();
    await settle();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]?.[0].idempotencyKey).not.toBe(send.mock.calls[0]?.[0].idempotencyKey);
  });

  it('offers Gmail and names the file when an attachment cannot be downloaded', async () => {
    const { compose, countdown, send } = await sendAsWork();
    send.mockResolvedValueOnce({
      ok: false,
      kind: 'attachment_read',
      detail: 'Gmail answered 404 for a.pdf',
    });
    countdown.finish();
    await settle();
    expect(compose.state.error?.message).toContain('a.pdf');
    expect(compose.state.error?.actions.map((action) => action.label)).toEqual([GMAIL_INSTEAD]);
  });

  it('clears a stale error when From changes', async () => {
    const { compose, countdown, send } = await sendAsWork();
    send.mockResolvedValueOnce({ ok: false, kind: 'auth', detail: 'Missing API Key' });
    countdown.finish();
    await settle();
    expect(compose.state.error).not.toBeNull();

    chooseFrom(compose, GMAIL);
    expect(compose.state.error).toBeNull();
  });

  it('treats a failed call to the service worker as a network failure', async () => {
    const { compose, countdown, send } = await sendAsWork();
    send.mockRejectedValueOnce(new Error('worker gone'));
    countdown.finish();
    await settle();
    expect(compose.state.error?.actions.map((action) => action.label)).toEqual(['Retry']);
    expect(compose.state.discards).toBe(0);
  });
});

describe('loading', () => {
  it('blocks Send until settings have loaded', async () => {
    const config = deferred<ComposeConfig>();
    const { compose, flow } = build({ loadConfig: () => config.promise });
    void flow.start();
    const request = pressSend(compose);
    expect(request.cancel).toHaveBeenCalledTimes(1);
    expect(compose.state.error?.message).toContain('still loading');
  });

  it('falls back to Gmail when settings cannot be loaded', async () => {
    const { compose } = await setup({
      loadConfig: async () => {
        throw new Error('no worker');
      },
    });
    expect(compose.state.error?.message).toContain('could not load its settings');
    expect(pressSend(compose).cancel).not.toHaveBeenCalled();
  });

  it('offers Gmail while settings are still loading', async () => {
    const config = deferred<ComposeConfig>();
    const { compose, flow } = build({ loadConfig: () => config.promise });
    void flow.start();
    pressSend(compose);
    runAction(compose, GMAIL_INSTEAD);
    expect(compose.state.gmailSends).toBe(1);
  });

  it('clears the still-loading message once settings arrive', async () => {
    const config = deferred<ComposeConfig>();
    const { compose, flow } = build({ loadConfig: () => config.promise });
    void flow.start();
    pressSend(compose);
    config.resolve(DEFAULT_CONFIG);
    await settle();
    expect(compose.state.error).toBeNull();
  });

  it('picks up a key added after the window opened', async () => {
    let loads = 0;
    const { compose, countdown } = await sendAsWork({
      loadConfig: async () => {
        loads += 1;
        return { ...DEFAULT_CONFIG, identities: [{ ...WORK, ready: loads > 1 }] };
      },
    });
    expect(compose.state.error).toBeNull();
    expect(countdown.started).toHaveLength(1);
  });
});

describe('while the draft is being prepared', () => {
  it('shows a cancellable overlay, and canceling sends nothing', async () => {
    const draft = deferred<Draft>();
    const { compose, countdown, send } = await setup({
      prepare: (fake) => {
        fake.state.readDraft = () => draft.promise;
      },
    });
    chooseFrom(compose, WORK.address);
    pressSend(compose);
    expect(compose.state.overlay?.text).toBe('Preparing to send as me@example.com…');

    compose.state.overlay?.onCancel?.();
    expect(compose.state.overlay).toBeNull();
    draft.resolve(draftWith());
    await settle();
    expect(countdown.started).toHaveLength(0);
    expect(send).not.toHaveBeenCalled();

    compose.state.readDraft = async () => draftWith();
    pressSend(compose);
    await settle();
    expect(countdown.started).toHaveLength(1);
  });

  it('sends nothing when the window closes while the sent-draft check is pending', async () => {
    const check = deferred<boolean>();
    const { compose, send } = await setup({
      config: { settings: { undoSeconds: 0, blindCopy: true } },
      wasDraftSent: () => check.promise,
    });
    chooseFrom(compose, WORK.address);
    pressSend(compose);
    await settle();
    compose.state.closedHandler?.();
    check.resolve(false);
    await settle();
    expect(send).not.toHaveBeenCalled();
  });

  it('sends nothing when the window closes while the original headers are being read', async () => {
    const context = deferred<ReplyContext>();
    const { compose, send } = await setup({
      config: { settings: { undoSeconds: 0, blindCopy: true } },
      prepare: (fake) => {
        fake.state.isReply = true;
        fake.state.replyContext = () => context.promise;
      },
    });
    chooseFrom(compose, WORK.address);
    pressSend(compose);
    await settle();
    compose.state.closedHandler?.();
    context.resolve({ messageId: '<orig@x>', inReplyTo: null, references: null });
    await settle();
    expect(send).not.toHaveBeenCalled();
  });
});

describe('a reply whose original recipients are unknown', () => {
  const never = () => new Promise<string[]>(() => undefined);

  it('asks to check From before letting Gmail send, then honors the second Send', async () => {
    const { compose } = await setup({
      prepare: (fake) => {
        fake.state.isReply = true;
        fake.state.loadOriginalRecipients = never;
      },
    });
    const first = pressSend(compose);
    expect(first.cancel).toHaveBeenCalledTimes(1);
    expect(compose.state.error?.message).toContain('could not tell which address');

    expect(pressSend(compose).cancel).not.toHaveBeenCalled();
  });

  it('asks to check From before sending as the default identity when the read fails', async () => {
    const { compose, countdown } = await setup({
      config: { identities: [{ ...WORK, isDefault: true }] },
      prepare: (fake) => {
        fake.state.isReply = true;
        fake.state.loadOriginalRecipients = async () => {
          throw new Error('thread not loaded');
        };
      },
    });
    pressSend(compose);
    await settle();
    expect(compose.state.error?.message).toContain('could not tell which address');
    expect(countdown.started).toHaveLength(0);

    pressSend(compose);
    await settle();
    expect(countdown.started).toHaveLength(1);
  });

  it('does not ask when the user picked From themselves', async () => {
    const { compose } = await setup({
      prepare: (fake) => {
        fake.state.isReply = true;
        fake.state.loadOriginalRecipients = never;
      },
    });
    chooseFrom(compose, GMAIL);
    expect(pressSend(compose).cancel).not.toHaveBeenCalled();
  });

  it('does not ask on a new message', async () => {
    const { compose } = await setup({
      prepare: (fake) => {
        fake.state.loadOriginalRecipients = never;
      },
    });
    expect(pressSend(compose).cancel).not.toHaveBeenCalled();
  });
});

describe('remembering the From address of a draft', () => {
  it('starts from the address chosen earlier for this draft', async () => {
    const { compose } = await setup({ rememberedFrom: WORK.address });
    expect(compose.state.fromControl?.selected).toBe(WORK.address);
    expect(pressSend(compose).cancel).toHaveBeenCalledTimes(1);
  });

  it('keeps the remembered address when the original recipients say otherwise', async () => {
    const other = { ...WORK, id: 'id-other', address: 'other@example.com' };
    const { compose } = await setup({
      config: { identities: [WORK, other] },
      rememberedFrom: WORK.address,
      prepare: (fake) => {
        fake.state.isReply = true;
        fake.state.loadOriginalRecipients = async () => [other.address];
      },
    });
    expect(compose.state.fromControl?.selected).toBe(WORK.address);
  });

  it('ignores a remembered address that is no longer configured', async () => {
    const { compose } = await setup({ rememberedFrom: 'gone@example.com' });
    expect(compose.state.fromControl?.selected).toBe(GMAIL);
  });

  it('still starts when the remembered choice cannot be read', async () => {
    const { compose } = await setup({
      recallFrom: async () => {
        throw new Error('no answer');
      },
    });
    expect(compose.state.fromControl?.selected).toBe(GMAIL);
  });

  it('records the address the user chooses', async () => {
    const { compose, rememberFrom } = await setup();
    chooseFrom(compose, WORK.address);
    expect(rememberFrom).toHaveBeenCalledWith(WORK.address);
  });

  it('does not record an address it chose itself', async () => {
    const { rememberFrom } = await setup({
      config: { identities: [{ ...WORK, isDefault: true }] },
    });
    expect(rememberFrom).not.toHaveBeenCalled();
  });
});

describe('telling the user what happened to a message', () => {
  it('confirms a send on the page, because Gmail only says the draft was discarded', async () => {
    const { countdown, notify } = await sendAsWork();
    countdown.finish();
    await settle();
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify.mock.calls[0]?.[0].kind).toBe('sent');
    expect(notify.mock.calls[0]?.[0].text).toContain(WORK.address);
  });

  it('says so when the window closes during the undo window', async () => {
    const { compose, send, notify } = await sendAsWork();
    compose.state.closedHandler?.();
    await settle();
    expect(send).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify.mock.calls[0]?.[0].kind).toBe('unsent');
    expect(notify.mock.calls[0]?.[0].text).toContain('"Hello"');
    expect(notify.mock.calls[0]?.[0].text).toContain('Drafts');
  });

  it('says so when the window closes while the draft is still being read', async () => {
    const reading = deferred<Draft>();
    const { compose, send, notify } = await sendAsWork({
      prepare: (fake) => {
        fake.state.readDraft = () => reading.promise;
      },
    });
    compose.state.closedHandler?.();
    reading.resolve(draftWith());
    await settle();
    expect(send).not.toHaveBeenCalled();
    expect(notify.mock.calls.map(([notice]) => notice.kind)).toEqual(['unsent']);
  });

  it('reports a failure that arrives after the window closed', async () => {
    const sending = deferred<SendResult>();
    const { compose, countdown, send, notify } = await sendAsWork();
    send.mockReturnValue(sending.promise);
    countdown.finish();
    await settle();
    compose.state.closedHandler?.();
    sending.resolve({ ok: false, kind: 'auth', detail: '' });
    await settle();
    expect(notify.mock.calls.map(([notice]) => notice.kind)).toEqual(['unsent']);
    expect(notify.mock.calls[0]?.[0].text).toContain('Resend rejected the API key');
    expect(notify.mock.calls[0]?.[0].text).toContain('Drafts');
  });

  it('reports a send that completed after the window closed, whose draft is left behind', async () => {
    const sending = deferred<SendResult>();
    const { compose, countdown, send, notify } = await sendAsWork();
    send.mockReturnValue(sending.promise);
    countdown.finish();
    await settle();
    compose.state.closedHandler?.();
    sending.resolve({ ok: true, providerId: 're_1' });
    await settle();
    expect(notify.mock.calls.map(([notice]) => notice.kind)).toEqual(['sent']);
    expect(notify.mock.calls[0]?.[0].text).toContain('Drafts');
  });

  it('says nothing when an idle window closes', async () => {
    const { compose, notify } = await setup();
    compose.state.closedHandler?.();
    expect(notify).not.toHaveBeenCalled();
  });

  it('says nothing when the user cancels', async () => {
    const { compose, notify } = await sendAsWork();
    compose.state.overlay?.onCancel?.();
    expect(notify).not.toHaveBeenCalled();
  });
});

describe('one From control', () => {
  const ME: GmailAlias = { address: GMAIL, name: 'Me' };
  const WORK_IN_GMAIL: GmailAlias = { address: WORK.address, name: 'Me Example' };
  const OLD: GmailAlias = { address: 'old@elsewhere.org', name: 'Me Old' };

  function gmailOffers(aliases: GmailAlias[], gmailFrom = GMAIL): SetupOptions {
    return {
      prepare: (fake) => {
        fake.state.gmailAliases = aliases;
        fake.state.gmailFrom = gmailFrom;
      },
    };
  }

  it('lists an address Gmail and ehlo both have once, with Gmail-only aliases last', async () => {
    const { compose } = await setup(gmailOffers([ME, WORK_IN_GMAIL, OLD]));
    expect(compose.state.fromControl?.entries.map((entry) => [entry.address, entry.route])).toEqual(
      [
        [GMAIL, 'gmail'],
        [WORK.address, 'ehlo'],
        [OLD.address, 'gmail'],
      ],
    );
  });

  it('makes Gmail send from a Gmail alias the user chooses, and leaves the send to Gmail', async () => {
    const { compose, rememberFrom } = await setup(gmailOffers([ME, OLD]));
    chooseFrom(compose, OLD.address);
    expect(compose.state.gmailFrom).toBe(OLD.address);
    expect(compose.state.fromControl?.selected).toBe(OLD.address);
    expect(rememberFrom).toHaveBeenCalledWith(OLD.address);
    expect(pressSend(compose).cancel).not.toHaveBeenCalled();
  });

  it('takes the send for an ehlo address and points Gmail at the same address when Gmail offers it', async () => {
    const { compose } = await setup(gmailOffers([ME, WORK_IN_GMAIL]));
    chooseFrom(compose, WORK.address);
    expect(compose.state.gmailFrom).toBe(WORK.address);
    expect(pressSend(compose).cancel).toHaveBeenCalledTimes(1);
  });

  it('points Gmail at the account address when Gmail does not offer the ehlo address', async () => {
    const { compose } = await setup(gmailOffers([ME, OLD], OLD.address));
    chooseFrom(compose, WORK.address);
    expect(compose.state.gmailFrom).toBe(GMAIL);
  });

  it('keeps the selection and says so when Gmail refuses a change', async () => {
    const { compose, rememberFrom } = await setup(gmailOffers([ME, OLD]));
    compose.state.gmailAcceptsFromChange = false;
    chooseFrom(compose, OLD.address);
    expect(compose.state.fromControl?.selected).toBe(GMAIL);
    expect(compose.state.error?.message).toContain('would not switch');
    expect(rememberFrom).not.toHaveBeenCalled();
  });

  it('follows a change Gmail makes itself while a Gmail entry is selected', async () => {
    const { compose } = await setup(gmailOffers([ME, OLD]));
    compose.state.gmailFromHandler?.(OLD.address);
    expect(compose.state.fromControl?.selected).toBe(OLD.address);
  });

  it("ignores Gmail's own change while an ehlo address is selected", async () => {
    const { compose } = await setup(gmailOffers([ME, OLD]));
    chooseFrom(compose, WORK.address);
    compose.state.gmailFromHandler?.(OLD.address);
    expect(compose.state.fromControl?.selected).toBe(WORK.address);
  });

  it('starts from the alias Gmail itself selected', async () => {
    const { compose } = await setup(gmailOffers([ME, OLD], OLD.address));
    expect(compose.state.fromControl?.selected).toBe(OLD.address);
    expect(compose.state.gmailFrom).toBe(OLD.address);
  });

  it('starts from the ehlo entry when Gmail selected an alias that ehlo also has', async () => {
    const { compose } = await setup(gmailOffers([ME, WORK_IN_GMAIL], WORK.address));
    expect(compose.state.fromControl?.selected).toBe(WORK.address);
    expect(pressSend(compose).cancel).toHaveBeenCalledTimes(1);
  });

  it('shows who the message is sent as for an ehlo address, and nothing for Gmail', async () => {
    const { compose } = await setup();
    chooseFrom(compose, WORK.address);
    expect(compose.state.sendingAs).toEqual({
      address: WORK.address,
      name: WORK.displayName,
      via: 'Resend',
      color: WORK.color,
    });
    chooseFrom(compose, GMAIL);
    expect(compose.state.sendingAs).toBeNull();
  });

  it("names Gmail's own From on the fallback button", async () => {
    const { compose } = await sendAsWork({
      prepare: (fake) => {
        fake.state.gmailAliases = [ME, WORK_IN_GMAIL];
        fake.state.readDraft = async () => {
          throw new DraftReadError('the message body');
        };
      },
    });
    expect(compose.state.error?.actions.map((action) => action.label)).toEqual([
      `Send through Gmail as ${WORK.address} instead`,
    ]);
  });

  it("never changes Gmail's From for an account with no ehlo address", async () => {
    const { compose } = await setup({
      config: { identities: [] },
      ...gmailOffers([ME, OLD], OLD.address),
    });
    expect(compose.state.fromControl).toBeNull();
    expect(compose.state.gmailFromRequests).toEqual([]);
    expect(compose.state.sendingAs).toBeNull();
  });

  it('asks to open the options for an alias the user wants to set up', async () => {
    const { compose, openSetup } = await setup(gmailOffers([ME, OLD]));
    compose.state.fromControl?.onSetup(OLD.address);
    expect(openSetup).toHaveBeenCalledWith({ address: OLD.address, name: 'Me Old' });
    expect(compose.state.fromControl?.selected).toBe(GMAIL);
  });
});

describe('what Gmail would really send', () => {
  const ME: GmailAlias = { address: GMAIL, name: 'Me' };
  const WORK_IN_GMAIL: GmailAlias = { address: WORK.address, name: 'Me Example' };
  const OLD: GmailAlias = { address: 'old@elsewhere.org', name: 'Me Old' };

  function gmailOffers(aliases: GmailAlias[]): SetupOptions {
    return {
      prepare: (fake) => {
        fake.state.gmailAliases = aliases;
      },
    };
  }

  it('resets From and says so when the selected address was removed from the options', async () => {
    let loads = 0;
    const { compose, countdown } = await sendAsWork({
      loadConfig: async () => {
        loads += 1;
        return { ...DEFAULT_CONFIG, identities: loads > 1 ? [] : [WORK] };
      },
    });
    expect(countdown.started).toHaveLength(0);
    expect(compose.state.error?.message).toContain(`${WORK.address} is no longer set up`);
    expect(compose.state.fromControl?.selected).toBe(GMAIL);
    expect(compose.state.sendingAs).toBeNull();
    expect(pressSend(compose).cancel).not.toHaveBeenCalled();
  });

  it('hands a removed address back to Gmail when Gmail still has it as an alias', async () => {
    let loads = 0;
    const { compose } = await sendAsWork({
      prepare: (fake) => {
        fake.state.gmailAliases = [ME, WORK_IN_GMAIL];
      },
      loadConfig: async () => {
        loads += 1;
        return { ...DEFAULT_CONFIG, identities: loads > 1 ? [] : [WORK] };
      },
    });
    expect(compose.state.fromControl?.selected).toBe(WORK.address);
    expect(
      compose.state.fromControl?.entries.find((entry) => entry.address === WORK.address)?.route,
    ).toBe('gmail');
    expect(compose.state.sendingAs).toBeNull();
  });

  it('stops Gmail from sending from an address the control does not show', async () => {
    const { compose } = await setup(gmailOffers([ME, OLD]));
    compose.state.gmailFrom = OLD.address;
    const first = pressSend(compose);
    expect(first.cancel).toHaveBeenCalledTimes(1);
    expect(compose.state.error?.message).toContain(GMAIL);
    expect(compose.state.error?.message).toContain(OLD.address);
    expect(compose.state.fromControl?.selected).toBe(OLD.address);
    expect(pressSend(compose).cancel).not.toHaveBeenCalled();
  });

  it('applies the same check to Schedule send', async () => {
    const { compose } = await setup(gmailOffers([ME, OLD]));
    compose.state.gmailFrom = OLD.address;
    expect(pressSend(compose, 'schedule').cancel).toHaveBeenCalledTimes(1);
  });

  it('does not check an account that has no ehlo address', async () => {
    const { compose } = await setup({ config: { identities: [] }, ...gmailOffers([ME, OLD]) });
    compose.state.gmailFrom = OLD.address;
    expect(pressSend(compose).cancel).not.toHaveBeenCalled();
  });

  it('selects the ehlo entry when Gmail itself moves to an address ehlo has', async () => {
    const { compose } = await setup(gmailOffers([ME, WORK_IN_GMAIL]));
    compose.state.gmailFrom = WORK.address;
    compose.state.gmailFromHandler?.(WORK.address);
    expect(compose.state.fromControl?.selected).toBe(WORK.address);
    expect(compose.state.sendingAs?.address).toBe(WORK.address);
    expect(pressSend(compose).cancel).toHaveBeenCalledTimes(1);
  });

  it('draws the From control again at Send, in case Gmail dropped it', async () => {
    const { compose } = await setup();
    compose.state.fromControl = null;
    pressSend(compose);
    expect(compose.state.fromControl).not.toBeNull();
  });
});

describe('when the From control cannot be shown', () => {
  function refusingControl(fake: FakeCompose): void {
    fake.handle.showFromControl = () => {
      throw new Error('From control could not be placed');
    };
  }

  it('stands down for that window and says Gmail will send', async () => {
    const { compose } = await setup({
      config: { identities: [{ ...WORK, isDefault: true }] },
      prepare: refusingControl,
    });
    expect(compose.state.error?.message).toContain('sends through Gmail');
    expect(compose.state.gmailFromRequests).toEqual([]);
    expect(compose.state.sendingAs).toBeNull();
    expect(pressSend(compose).cancel).not.toHaveBeenCalled();
  });

  it('stops the send and stands down when the control is lost later', async () => {
    const { compose } = await setup();
    chooseFrom(compose, WORK.address);
    refusingControl(compose);
    expect(pressSend(compose).cancel).toHaveBeenCalledTimes(1);
    expect(compose.state.error?.message).toContain('sends through Gmail');
    expect(compose.state.sendingAs).toBeNull();
    expect(pressSend(compose).cancel).not.toHaveBeenCalled();
  });
});

describe('a tab that lost touch with ehlo', () => {
  it('asks for a reload when the settings cannot be loaded for that reason', async () => {
    const { compose } = await setup({
      loadConfig: async () => {
        throw new ExtensionGoneError();
      },
    });
    expect(compose.state.error?.message).toContain('Reload the tab');
    expect(compose.state.error?.message).not.toContain('could not load its settings');
  });

  it('still names the settings when loading fails for another reason', async () => {
    const { compose } = await setup({
      loadConfig: async () => {
        throw new Error('boom');
      },
    });
    expect(compose.state.error?.message).toContain('could not load its settings');
  });

  it('stops a send and asks for a reload, sending nothing', async () => {
    let loads = 0;
    const { compose, send, request } = await sendAsWork({
      loadConfig: async () => {
        loads += 1;
        if (loads > 1) throw new ExtensionGoneError();
        return DEFAULT_CONFIG;
      },
    });
    expect(request.cancel).toHaveBeenCalled();
    expect(compose.state.error?.message).toContain('Reload the tab');
    expect(compose.state.error?.message).toContain('Nothing was sent');
    expect(compose.state.overlay).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });
});

describe("the address's color", () => {
  it('is carried by the countdown, with how much time is left', async () => {
    const { compose, countdown } = await sendAsWork();
    expect(compose.state.overlay).toMatchObject({
      color: WORK.color,
      countdown: { total: 5, remaining: 5 },
    });
    countdown.started[0]?.onTick(3);
    expect(compose.state.overlay?.countdown).toEqual({ total: 5, remaining: 3 });
  });

  it('is carried while sending, without a countdown', async () => {
    const { compose, countdown, send } = await sendAsWork();
    send.mockImplementationOnce(() => new Promise(() => undefined));
    countdown.finish();
    await settle();
    expect(compose.state.overlay).toMatchObject({
      text: 'Sending as me@example.com…',
      color: WORK.color,
    });
    expect(compose.state.overlay?.countdown).toBeUndefined();
  });

  it('is carried by the notice that the message was sent, with the address', async () => {
    const { countdown, notify } = await sendAsWork();
    countdown.finish();
    await settle();
    expect(notify.mock.calls[0]?.[0]).toMatchObject({
      kind: 'sent',
      address: WORK.address,
      color: WORK.color,
    });
  });
});

describe('losing touch with ehlo while the message is being sent', () => {
  it('says it cannot tell whether the message went, and offers no retry', async () => {
    const { compose, countdown, send } = await sendAsWork();
    send.mockRejectedValueOnce(new ExtensionGoneError());
    countdown.finish();
    await settle();
    expect(compose.state.overlay).toBeNull();
    expect(compose.state.error?.message).toContain('cannot tell whether');
    expect(compose.state.error?.message).toContain('Reload the tab');
    expect(compose.state.error?.message).not.toContain('Could not reach Resend');
    expect(compose.state.error?.actions).toEqual([]);
    expect(compose.state.discards).toBe(0);
  });

  it('says the same on the page when the window is already closed', async () => {
    const { compose, countdown, send, notify } = await sendAsWork();
    let fail!: (error: unknown) => void;
    send.mockImplementationOnce(() => new Promise((_resolve, reject) => (fail = reject)));
    countdown.finish();
    await settle();
    compose.state.closedHandler?.();
    fail(new ExtensionGoneError());
    await settle();
    expect(notify.mock.calls.map(([notice]) => notice.kind)).toEqual(['unsent']);
    expect(notify.mock.calls[0]?.[0].text).toContain('cannot tell whether');
  });
});

describe('signatures', () => {
  const SIGNED = { ...WORK, signatureHtml: '<div>Work</div>' };
  const PLAIN = { ...WORK, id: 'id-plain', address: 'plain@example.com' };
  const config = { identities: [SIGNED, PLAIN], gmailSignatures: ['<div>Gmail</div>'] };

  it('tells the window which signatures are ehlo’s and which Gmail’s before it sets one', async () => {
    const { compose } = await setup({ config });
    expect(compose.state.known).toEqual({ ehlo: ['<div>Work</div>'], gmail: ['<div>Gmail</div>'] });
    expect(compose.state.order.indexOf('know')).toBe(0);
  });

  it('puts in the signature of the ehlo address that is chosen', async () => {
    const { compose } = await setup({ config });
    chooseFrom(compose, SIGNED.address);
    expect(compose.state.signature).toBe('<div>Work</div>');
  });

  it('sets Gmail’s From first, so that what Gmail puts in is seen before ehlo’s goes over it', async () => {
    const { compose } = await setup({ config });
    compose.state.order.length = 0;
    chooseFrom(compose, SIGNED.address);
    expect(compose.state.order).toEqual(['from', 'signature']);
  });

  it('puts back the message’s own signature when a Gmail address is chosen', async () => {
    const { compose } = await setup({ config });
    chooseFrom(compose, SIGNED.address);
    chooseFrom(compose, GMAIL);
    expect(compose.state.signature).toBeNull();
  });

  it('puts it back for an ehlo address that has no signature', async () => {
    const { compose } = await setup({ config });
    chooseFrom(compose, SIGNED.address);
    chooseFrom(compose, PLAIN.address);
    expect(compose.state.signature).toBeNull();
  });

  it('reads an address saved before signatures existed as having none', async () => {
    const { compose } = await setup();
    chooseFrom(compose, WORK.address);
    expect(compose.state.known).toEqual({ ehlo: [], gmail: [] });
    expect(compose.state.signature).toBeNull();
  });

  it('opens a window on the default address with its signature', async () => {
    const { compose } = await setup({
      config: { ...config, identities: [{ ...SIGNED, isDefault: true }] },
    });
    expect(compose.state.signature).toBe('<div>Work</div>');
  });

  it('puts its signature in again when Gmail changes its From under an ehlo address', async () => {
    const { compose } = await setup({ config });
    chooseFrom(compose, SIGNED.address);
    compose.state.signature = undefined;
    compose.state.gmailFromHandler?.('old@elsewhere.org');
    expect(compose.state.signature).toBe('<div>Work</div>');
  });

  it('puts the message’s own signature back before it changes Gmail’s From to a Gmail address', async () => {
    const { compose } = await setup({ config });
    chooseFrom(compose, SIGNED.address);
    compose.state.order.length = 0;
    chooseFrom(compose, GMAIL);
    expect(compose.state.order.slice(0, 2)).toEqual(['signature', 'from']);
    expect(compose.state.signature).toBeNull();
  });

  it('puts ehlo’s signature in again when Gmail refuses the change of From', async () => {
    const { compose } = await setup({ config });
    chooseFrom(compose, SIGNED.address);
    compose.state.gmailAcceptsFromChange = false;
    compose.state.order.length = 0;
    chooseFrom(compose, GMAIL);
    expect(compose.state.order).toEqual(['signature', 'from', 'signature']);
    expect(compose.state.signature).toBe('<div>Work</div>');
  });

  it('puts the message’s own signature back when it stands down', async () => {
    const { compose } = await setup({
      config: { ...config, identities: [{ ...SIGNED, isDefault: true }] },
      prepare: (fake) => {
        fake.handle.showFromControl = () => {
          throw new Error('no row to put it in');
        };
      },
    });
    expect(compose.state.signature).toBeNull();
  });

  it('touches no signature for an account without ehlo addresses', async () => {
    const { compose } = await setup({ config: { identities: [] } });
    expect(compose.state.known).toBeNull();
    expect(compose.state.signature).toBeUndefined();
  });
});
