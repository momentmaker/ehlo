import { validateDraft } from '../message/validate-draft';
import type {
  ComposeConfig,
  Draft,
  Identity,
  ReplyContext,
  SendPayload,
  SendResult,
} from '../types';
import { DraftReadError } from './compose-handle';
import type { ComposeHandle, ErrorAction, FromOption, SendRequest } from './compose-handle';
import type { Countdown } from './countdown';
import { describeFailure } from './failure-text';
import { pickInitialFrom } from './pick-from';

export interface SendFlowDeps {
  compose: ComposeHandle;
  gmailAccount: string;
  loadConfig(): Promise<ComposeConfig>;
  wasDraftSent(draftId: string): Promise<boolean>;
  send(payload: SendPayload): Promise<SendResult>;
  startCountdown(
    seconds: number,
    onTick: (remaining: number) => void,
    onDone: () => void,
  ): Countdown;
  newIdempotencyKey(): string;
  recallFrom(): Promise<string | null>;
  rememberFrom(address: string): void;
  // Reaches the user even after the compose window is gone.
  notify(notice: PageNotice): void;
}

export interface PageNotice {
  kind: 'sent' | 'unsent';
  text: string;
}

const MAX_SHOWN_SUBJECT = 60;

function naming(subject: string | null): string {
  if (subject === null) return 'your message';
  const shown = subject.trim() === '' ? '(no subject)' : subject.slice(0, MAX_SHOWN_SUBJECT);
  return `"${shown}"`;
}

type FlowState = 'loading' | 'idle' | 'validating' | 'countdown' | 'sending' | 'sent';

interface SendOptions {
  confirmedResend: boolean;
  withoutThreading: boolean;
}

interface UncertainAttempt {
  fingerprint: string;
  idempotencyKey: string;
}

const NO_IDENTITIES: ComposeConfig = {
  identities: [],
  settings: { undoSeconds: 0, blindCopy: false },
};

function fingerprintOf(draft: Draft, identityId: string, reply: ReplyContext | null): string {
  return JSON.stringify({ draft, identityId, reply });
}

export function createSendFlow(deps: SendFlowDeps): { start(): Promise<void> } {
  const { compose, gmailAccount } = deps;
  let state: FlowState = 'loading';
  let config = NO_IDENTITIES;
  let originalRecipients: string[] = [];
  let recipientsKnown = false;
  let selected = gmailAccount;
  let fromConfirmed = false;
  let closed = false;
  let attempt = 0;
  let countdown: Countdown | null = null;
  let uncertain: UncertainAttempt | null = null;
  let loadingNoticeShown = false;
  let pendingSubject: string | null = null;

  function isOffered(address: string | null): address is string {
    return (
      address !== null &&
      (address === gmailAccount ||
        config.identities.some((identity) => identity.address === address))
    );
  }

  function selectedIdentity(): Identity | undefined {
    return config.identities.find((identity) => identity.address === selected);
  }

  function addressedIdentity(): Identity | undefined {
    const addressed = originalRecipients.map((address) => address.toLowerCase());
    return config.identities.find((identity) => addressed.includes(identity.address.toLowerCase()));
  }

  function fromNeedsChecking(): boolean {
    return compose.isReply() && config.identities.length > 0 && !recipientsKnown && !fromConfirmed;
  }

  function renderFromControl(): void {
    if (config.identities.length === 0) return;
    const options: FromOption[] = [
      { address: gmailAccount, label: gmailAccount },
      ...config.identities.map((identity) => ({
        address: identity.address,
        label: `${identity.displayName} <${identity.address}>`,
      })),
    ];
    compose.showFromControl(options, selected, (address) => {
      selected = address;
      fromConfirmed = true;
      deps.rememberFrom(address);
      if (state === 'idle') compose.clearError();
    });
  }

  function isCurrent(mine: number): boolean {
    return mine === attempt && !closed;
  }

  function whenIdle(action: () => void): () => void {
    return () => {
      if (state === 'idle' && !closed) action();
    };
  }

  function sendFromGmail(): void {
    compose.clearError();
    compose.sendWithGmail();
  }

  function gmailInstead(): ErrorAction {
    return { label: 'Send from Gmail address instead', run: whenIdle(sendFromGmail) };
  }

  function stop(message: string, actions: ErrorAction[]): void {
    state = 'idle';
    if (closed) return;
    compose.showOverlay(null);
    compose.showError(message, actions);
  }

  function cancelAttempt(): void {
    if (state !== 'validating' && state !== 'countdown') return;
    attempt += 1;
    countdown?.cancel();
    countdown = null;
    state = 'idle';
    compose.showOverlay(null);
  }

  async function deliver(
    identity: Identity,
    payload: SendPayload,
    options: SendOptions,
  ): Promise<void> {
    state = 'sending';
    if (!closed) {
      compose.clearError();
      compose.showOverlay({ text: `Sending as ${identity.address}…`, onCancel: null });
    }

    let result: SendResult;
    try {
      result = await deps.send(payload);
    } catch (error) {
      result = { ok: false, kind: 'network', detail: String(error) };
    }

    if (result.ok) {
      uncertain = null;
      state = 'sent';
      if (closed) {
        deps.notify({
          kind: 'sent',
          text: `Sent ${naming(payload.draft.subject)} as ${identity.address}. Its draft is still in Drafts and can be deleted.`,
        });
        return;
      }
      compose.showOverlay(null);
      compose.discardAndClose();
      deps.notify({
        kind: 'sent',
        text: `Sent as ${identity.address}. Gmail's "Draft discarded" notice is about the leftover draft, not your message.`,
      });
      return;
    }

    uncertain =
      result.kind === 'network'
        ? {
            fingerprint: fingerprintOf(payload.draft, payload.identityId, payload.reply),
            idempotencyKey: payload.idempotencyKey,
          }
        : null;

    if (closed) {
      state = 'idle';
      deps.notify({
        kind: 'unsent',
        text: `ehlo could not send ${naming(payload.draft.subject)}. ${describeFailure(result, identity)} It is still in Drafts.`,
      });
      return;
    }

    const actions: ErrorAction[] = [];
    if (result.kind === 'network') {
      actions.push({
        label: 'Retry',
        run: whenIdle(() => void beginCustomSend(identity, options)),
      });
    }
    if (result.kind === 'attachment_read') actions.push(gmailInstead());
    stop(describeFailure(result, identity), actions);
  }

  function startUndoWindow(identity: Identity, payload: SendPayload, options: SendOptions): void {
    const seconds = config.settings.undoSeconds;
    if (seconds === 0) {
      void deliver(identity, payload, options);
      return;
    }

    state = 'countdown';
    const show = (remaining: number): void => {
      compose.showOverlay({
        text: `Sending as ${identity.address} in ${remaining}s`,
        onCancel: cancelAttempt,
      });
    };

    show(seconds);
    countdown = deps.startCountdown(seconds, show, () => {
      countdown = null;
      void deliver(identity, payload, options);
    });
  }

  async function prepare(identity: Identity, options: SendOptions, mine: number): Promise<void> {
    try {
      const refreshed = await deps.loadConfig();
      if (!isCurrent(mine)) return;
      config = refreshed;
    } catch {
      if (!isCurrent(mine)) return;
    }

    let draft: Draft;
    try {
      draft = await compose.readDraft();
    } catch (error) {
      if (!isCurrent(mine)) return;
      const part = error instanceof DraftReadError ? error.part : 'the draft';
      stop(`ehlo could not read ${part}, so nothing was sent.`, [gmailInstead()]);
      return;
    }
    if (!isCurrent(mine)) return;
    pendingSubject = draft.subject;

    const alreadySent =
      !options.confirmedResend &&
      draft.draftId !== null &&
      (await deps.wasDraftSent(draft.draftId));
    if (!isCurrent(mine)) return;

    const problem = validateDraft(draft, {
      hasApiKey: config.identities.some((current) => current.id === identity.id && current.ready),
      alreadySent,
      blindCopy: config.settings.blindCopy,
    });
    if (problem) {
      const sendAgain: ErrorAction = {
        label: 'Send again',
        run: whenIdle(() => void beginCustomSend(identity, { ...options, confirmedResend: true })),
      };
      stop(problem.message, problem.kind === 'already_sent' ? [sendAgain] : []);
      return;
    }

    let reply: ReplyContext | null = null;
    if (compose.isReply() && !options.withoutThreading) {
      try {
        reply = await compose.replyContext();
      } catch {
        if (!isCurrent(mine)) return;
        const withoutThreading: ErrorAction = {
          label: 'Send without threading',
          run: whenIdle(
            () => void beginCustomSend(identity, { ...options, withoutThreading: true }),
          ),
        };
        stop(
          "ehlo could not read the original message's headers, so this reply would not thread.",
          [withoutThreading, gmailInstead()],
        );
        return;
      }
      if (!isCurrent(mine)) return;
    }

    const fingerprint = fingerprintOf(draft, identity.id, reply);
    const idempotencyKey =
      uncertain?.fingerprint === fingerprint ? uncertain.idempotencyKey : deps.newIdempotencyKey();

    startUndoWindow(
      identity,
      { draft, identityId: identity.id, gmailAccount, reply, idempotencyKey },
      options,
    );
  }

  async function beginCustomSend(identity: Identity, options: SendOptions): Promise<void> {
    attempt += 1;
    const mine = attempt;
    pendingSubject = null;
    state = 'validating';
    compose.clearError();
    compose.showOverlay({
      text: `Preparing to send as ${identity.address}…`,
      onCancel: cancelAttempt,
    });
    try {
      await prepare(identity, options, mine);
    } catch (error) {
      if (!isCurrent(mine)) return;
      stop(`ehlo hit an unexpected problem, so nothing was sent. ${String(error)}`, [
        gmailInstead(),
      ]);
    }
  }

  function handleSendRequest(request: SendRequest): void {
    if (state === 'loading') {
      request.cancel();
      loadingNoticeShown = true;
      compose.showError('ehlo is still loading. Press Send again in a moment.', [
        {
          label: 'Send from Gmail address instead',
          run: () => {
            if (state === 'loading' && !closed) sendFromGmail();
          },
        },
      ]);
      return;
    }
    if (state !== 'idle') {
      request.cancel();
      return;
    }

    if (fromNeedsChecking()) {
      request.cancel();
      fromConfirmed = true;
      compose.showError(
        'ehlo could not tell which address this conversation was sent to. Check the From address, then press Send again.',
        [],
      );
      return;
    }

    const identity = selectedIdentity();
    if (identity) {
      request.cancel();
      if (request.kind === 'schedule') {
        compose.showError(
          'Schedule send is not supported for custom addresses. Choose your Gmail address in From to schedule this message.',
          [],
        );
        return;
      }
      void beginCustomSend(identity, { confirmedResend: false, withoutThreading: false });
      return;
    }

    const intended = addressedIdentity();
    if (intended && request.kind === 'send') {
      request.cancel();
      compose.showError(
        `This conversation was sent to ${intended.address}. Send from Gmail anyway?`,
        [
          { label: 'Send from Gmail', run: whenIdle(sendFromGmail) },
          { label: 'Cancel', run: () => compose.clearError() },
        ],
      );
    }
  }

  async function start(): Promise<void> {
    compose.onSendRequested(handleSendRequest);
    compose.onClosed(() => {
      const interrupted = state === 'validating' || state === 'countdown';
      closed = true;
      countdown?.cancel();
      countdown = null;
      if (!interrupted) return;
      deps.notify({
        kind: 'unsent',
        text: `ehlo did not send ${naming(pendingSubject)} because its window was closed before sending started. It is still in Drafts.`,
      });
    });

    let loaded = true;
    let remembered: string | null = null;
    try {
      [config, remembered] = await Promise.all([
        deps.loadConfig(),
        deps.recallFrom().catch(() => null),
      ]);
    } catch {
      loaded = false;
    }

    state = 'idle';
    if (!loaded) {
      compose.showError(
        'ehlo could not load its settings. This window will send from your Gmail address.',
        [],
      );
    } else if (loadingNoticeShown) {
      compose.clearError();
    }

    if (isOffered(remembered)) {
      selected = remembered;
      fromConfirmed = true;
    } else {
      selected = pickInitialFrom({
        identities: config.identities,
        gmailAccount,
        originalRecipients,
      });
    }
    renderFromControl();
    if (config.identities.length === 0) return;

    compose.originalRecipients().then(
      (recipients) => {
        originalRecipients = recipients;
        recipientsKnown = true;
        if (fromConfirmed || closed) return;
        selected = pickInitialFrom({
          identities: config.identities,
          gmailAccount,
          originalRecipients,
        });
        renderFromControl();
      },
      () => undefined,
    );
  }

  return { start };
}
