import { describe, expect, it, vi } from 'vitest';
import { draftWith, GMAIL, WORK } from '../testing/fixtures';
import type { ComposeConfig, Draft, ReplyContext, SendPayload, SendResult } from '../types';
import { DraftReadError } from './compose-handle';
import type {
  ComposeHandle,
  ErrorAction,
  FromOption,
  OverlayState,
  SendRequest,
} from './compose-handle';
import { createSendFlow } from './send-flow';
import type { PageNotice } from './send-flow';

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
      options: FromOption[];
      selected: string;
      onChange: (address: string) => void;
    } | null,
    overlay: null as OverlayState | null,
    error: null as { message: string; actions: ErrorAction[] } | null,
    gmailSends: 0,
    discards: 0,
    sendHandler: null as ((request: SendRequest) => void) | null,
    closedHandler: null as (() => void) | null,
  };

  const handle: ComposeHandle = {
    isReply: () => state.isReply,
    originalRecipients: () => state.loadOriginalRecipients(),
    readDraft: () => state.readDraft(),
    replyContext: () => state.replyContext(),
    onSendRequested: (handler) => {
      state.sendHandler = handler;
    },
    showFromControl: (options, selected, onChange) => {
      state.fromControl = { options, selected, onChange };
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
  };

  return { state, handle };
}

type FakeCompose = ReturnType<typeof fakeCompose>;

function manualCountdown() {
  const started: {
    seconds: number;
    onTick: (remaining: number) => void;
    onDone: () => void;
    cancelled: boolean;
  }[] = [];
  return {
    started,
    start(seconds: number, onTick: (remaining: number) => void, onDone: () => void) {
      const entry = { seconds, onTick, onDone, cancelled: false };
      started.push(entry);
      return {
        cancel: () => {
          entry.cancelled = true;
        },
      };
    },
    finish() {
      const last = started[started.length - 1];
      if (last && !last.cancelled) last.onDone();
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
  });
  return { compose, countdown, send, flow, rememberFrom, notify };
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
    expect(compose.state.fromControl?.options.map((option) => option.address)).toEqual([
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

  it('sends nothing when the user cancels, and can send again afterwards', async () => {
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
    expect(countdown.started[0]?.cancelled).toBe(true);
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

    runAction(compose, 'Send from Gmail address instead');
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
      'Send from Gmail address instead',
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
    expect(compose.state.error?.message).toContain('no API key');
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
    expect(compose.state.error?.actions.map((action) => action.label)).toEqual([
      'Send from Gmail address instead',
    ]);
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
    runAction(compose, 'Send from Gmail address instead');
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
  it('shows a cancellable overlay, and cancelling sends nothing', async () => {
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

  it('asks to check From before letting Gmail send, then honours the second Send', async () => {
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
