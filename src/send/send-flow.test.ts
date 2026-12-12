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
  loadConfig?: () => Promise<ComposeConfig>;
}

function build(options: SetupOptions = {}) {
  const compose = fakeCompose();
  options.prepare?.(compose);
  const countdown = manualCountdown();
  const send = vi.fn<(payload: SendPayload) => Promise<SendResult>>(async () => ({
    ok: true,
    providerId: 're_1',
  }));
  const config: ComposeConfig = {
    identities: [WORK],
    settings: { undoSeconds: 5, blindCopy: true },
    hasApiKey: true,
    ...options.config,
  };
  const flow = createSendFlow({
    compose: compose.handle,
    gmailAccount: GMAIL,
    loadConfig: options.loadConfig ?? (async () => config),
    wasDraftSent: async () => options.alreadySent ?? false,
    send,
    startCountdown: countdown.start,
    newIdempotencyKey: () => 'key-1',
  });
  return { compose, countdown, send, flow };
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

  it('stops when no Resend key is configured', async () => {
    const { compose, countdown } = await sendAsWork({ config: { hasApiKey: false } });
    expect(compose.state.error?.message).toContain('Resend API key');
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
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]?.[0]).toEqual(send.mock.calls[0]?.[0]);
    expect(compose.state.discards).toBe(1);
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
});
