import { validateDraft } from '../message/validate-draft';
import { sameAddress } from '../settings/schema';
import type {
  ComposeConfig,
  ComposeIdentity,
  Draft,
  ReplyContext,
  SendPayload,
  SendResult,
} from '../types';
import { DraftReadError } from './compose-handle';
import type { ComposeHandle, ErrorAction, KnownSignatures, SendRequest } from './compose-handle';
import type { Countdown } from './countdown';
import { ExtensionGoneError } from './extension-gone';
import { describeFailure } from './failure-text';
import { buildFromEntries, findEntry, pickStartingAddress } from './from-entries';
import type { FromEntry } from './from-entries';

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
  now(): number;
  openSetup(alias: { address: string; name: string }): void;
}

export interface PageNotice {
  kind: 'sent' | 'unsent';
  text: string;
  // The ehlo address the notice is about, when there is one.
  address?: string;
  color?: string;
}

const MAX_SHOWN_SUBJECT = 60;
const TAB_LOST_TOUCH =
  'This tab was open before ehlo was updated or turned off. Reload the tab to send from your own addresses.';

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
  dismissedNudges: [],
  gmailSignatures: [],
};

function fingerprintOf(draft: Draft, identityId: string, reply: ReplyContext | null): string {
  return JSON.stringify({ draft, identityId, reply });
}

export function createSendFlow(deps: SendFlowDeps): { start(): Promise<void> } {
  const { compose, gmailAccount } = deps;
  let state: FlowState = 'loading';
  let config = NO_IDENTITIES;
  let entries: FromEntry[] = [];
  let originalRecipients: string[] = [];
  let recipientsKnown = false;
  let selected = gmailAccount;
  let gmailFromAtOpen = gmailAccount;
  let fromConfirmed = false;
  let closed = false;
  let attempt = 0;
  let countdown: Countdown | null = null;
  let uncertain: UncertainAttempt | null = null;
  let loadingNoticeShown = false;
  let pendingSubject: string | null = null;
  let controlShown = false;

  function selectedIdentity(): ComposeIdentity | undefined {
    return config.identities.find((identity) => sameAddress(identity.address, selected));
  }

  function addressedIdentity(): ComposeIdentity | undefined {
    return config.identities.find((identity) =>
      originalRecipients.some((recipient) => sameAddress(recipient, identity.address)),
    );
  }

  function fromNeedsChecking(): boolean {
    return compose.isReply() && config.identities.length > 0 && !recipientsKnown && !fromConfirmed;
  }

  function gmailOffers(address: string): boolean {
    return compose.gmailFromChoices().some((choice) => sameAddress(choice.address, address));
  }

  function knownSignatures(): KnownSignatures {
    return {
      ehlo: config.identities.flatMap((identity) =>
        identity.signatureHtml ? [identity.signatureHtml] : [],
      ),
      gmail: config.gmailSignatures,
    };
  }

  // For an ehlo address Gmail's From is set before the signature: Gmail may put in a signature
  // of its own when its From changes, and the window has to see that happen to know it was not
  // the user.
  function applySelection(): void {
    if (config.identities.length === 0 && !controlShown) return;
    const identity = selectedIdentity();
    if (!identity) {
      compose.showSendingAs(null);
      if (!sameAddress(compose.gmailFrom(), selected)) compose.setGmailFrom(selected);
      compose.setSignature(null);
      return;
    }
    compose.setGmailFrom(gmailOffers(identity.address) ? identity.address : gmailAccount);
    compose.showSendingAs({
      address: identity.address,
      name: identity.displayName,
      via: identity.providerLabel,
      color: identity.color,
    });
    compose.setSignature(identity.signatureHtml ?? null);
  }

  function chooseFrom(address: string): void {
    const entry = findEntry(entries, address);
    if (!entry) return;
    // For a Gmail address the message gets its own signature back first: Gmail swaps signatures
    // by its own rule when its From changes, and only over a signature it knows.
    if (entry.route === 'gmail') compose.setSignature(null);
    if (entry.route === 'gmail' && !compose.setGmailFrom(entry.address)) {
      compose.setSignature(selectedIdentity()?.signatureHtml ?? null);
      renderFromControl();
      if (state === 'idle') {
        compose.showError(
          `Gmail would not switch to ${entry.address}, so From was left as it was.`,
          [],
        );
      }
      return;
    }
    selected = entry.address;
    fromConfirmed = true;
    deps.rememberFrom(entry.address);
    if (state === 'idle') compose.clearError();
    applySelection();
    renderFromControl();
  }

  function currentEntries(): FromEntry[] {
    return buildFromEntries({
      gmailAccount,
      identities: config.identities,
      gmailAliases: compose.gmailFromChoices(),
      now: deps.now(),
    });
  }

  function standDown(): void {
    config = NO_IDENTITIES;
    controlShown = false;
    selected = gmailAccount;
    compose.showSendingAs(null);
    compose.setSignature(null);
    compose.showError(
      'ehlo could not show its From control in this window, so this window sends through Gmail.',
      [],
    );
  }

  function renderFromControl(): boolean {
    if (config.identities.length === 0 && !controlShown) return true;
    entries = currentEntries();
    try {
      compose.showFromControl(entries, selected, {
        onChange: chooseFrom,
        onSetup: (address) => {
          const entry = findEntry(entries, address);
          if (entry) deps.openSetup({ address: entry.address, name: entry.name });
        },
      });
    } catch {
      standDown();
      return false;
    }
    controlShown = true;
    return true;
  }

  function followGmail(address: string): void {
    if (closed || state === 'loading') return;
    const identity = selectedIdentity();
    if (identity) {
      // Gmail may have swapped in a signature of its own a moment after its From changed.
      compose.setSignature(identity.signatureHtml ?? null);
      return;
    }
    const entry = findEntry(entries, address);
    if (!entry || sameAddress(entry.address, selected)) return;
    selected = entry.address;
    applySelection();
    renderFromControl();
  }

  function showWhatGmailUses(): void {
    const gmailIsOn = compose.gmailFrom();
    entries = currentEntries();
    selected = findEntry(entries, gmailIsOn)?.address ?? gmailIsOn;
    applySelection();
    renderFromControl();
  }

  function startingAddress(): string {
    return pickStartingAddress({
      entries,
      identities: config.identities,
      gmailAccount,
      originalRecipients,
      gmailFrom: gmailFromAtOpen,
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

  function gmailInsteadLabel(): string {
    return `Send through Gmail as ${compose.gmailFrom()} instead`;
  }

  function gmailInstead(): ErrorAction {
    return { label: gmailInsteadLabel(), run: whenIdle(sendFromGmail) };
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

  // The request may or may not have reached Resend before the tab was cut off, and a retry from
  // this tab cannot work, so the honest answer is "check first".
  function lostTouchWhileSending(payload: SendPayload): void {
    uncertain = null;
    const text = `${TAB_LOST_TOUCH} That happened while ${naming(payload.draft.subject)} was being sent, so ehlo cannot tell whether it went. Check before sending it again.`;
    if (closed) {
      state = 'idle';
      deps.notify({ kind: 'unsent', text });
      return;
    }
    stop(text, []);
  }

  async function deliver(
    identity: ComposeIdentity,
    payload: SendPayload,
    options: SendOptions,
  ): Promise<void> {
    state = 'sending';
    if (!closed) {
      compose.clearError();
      compose.showOverlay({
        text: `Sending as ${identity.address}…`,
        onCancel: null,
        color: identity.color,
      });
    }

    let result: SendResult;
    try {
      result = await deps.send(payload);
    } catch (error) {
      if (error instanceof ExtensionGoneError) {
        lostTouchWhileSending(payload);
        return;
      }
      result = { ok: false, kind: 'network', detail: String(error) };
    }

    if (result.ok) {
      uncertain = null;
      state = 'sent';
      if (closed) {
        deps.notify({
          kind: 'sent',
          text: `Sent ${naming(payload.draft.subject)} as ${identity.address}. Its draft is still in Drafts and can be deleted.`,
          address: identity.address,
          color: identity.color,
        });
        return;
      }
      compose.showOverlay(null);
      compose.discardAndClose();
      deps.notify({
        kind: 'sent',
        text: `Sent as ${identity.address}. Gmail's "Draft discarded" notice is about the leftover draft, not your message.`,
        address: identity.address,
        color: identity.color,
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
        address: identity.address,
        color: identity.color,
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

  function startUndoWindow(
    identity: ComposeIdentity,
    payload: SendPayload,
    options: SendOptions,
  ): void {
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
        color: identity.color,
        countdown: { total: seconds, remaining },
      });
    };

    show(seconds);
    countdown = deps.startCountdown(seconds, show, () => {
      countdown = null;
      void deliver(identity, payload, options);
    });
  }

  async function prepare(
    identity: ComposeIdentity,
    options: SendOptions,
    mine: number,
  ): Promise<void> {
    try {
      const refreshed = await deps.loadConfig();
      if (!isCurrent(mine)) return;
      config = refreshed;
    } catch (error) {
      if (!isCurrent(mine)) return;
      if (error instanceof ExtensionGoneError) {
        stop(`${TAB_LOST_TOUCH} Nothing was sent.`, []);
        return;
      }
    }

    if (!config.identities.some((current) => current.id === identity.id)) {
      showWhatGmailUses();
      stop(
        `${identity.address} is no longer set up in ehlo's options, so nothing was sent. From now shows ${selected}, which Gmail sends.`,
        [],
      );
      return;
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

  async function beginCustomSend(identity: ComposeIdentity, options: SendOptions): Promise<void> {
    attempt += 1;
    const mine = attempt;
    pendingSubject = null;
    state = 'validating';
    compose.clearError();
    compose.showOverlay({
      text: `Preparing to send as ${identity.address}…`,
      onCancel: cancelAttempt,
      color: identity.color,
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
          label: gmailInsteadLabel(),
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

    if (controlShown && !renderFromControl()) {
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

    if (controlShown) {
      const gmailIsOn = compose.gmailFrom();
      if (!sameAddress(gmailIsOn, selected)) {
        request.cancel();
        const shown = selected;
        showWhatGmailUses();
        compose.showError(
          `From showed ${shown}, but Gmail was set to send from ${gmailIsOn}. From now shows the address that will be used. Check it, then press Send again.`,
          [],
        );
        return;
      }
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
    compose.onGmailFromChanged(followGmail);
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
    let gone = false;
    let remembered: string | null = null;
    try {
      [config, remembered] = await Promise.all([
        deps.loadConfig(),
        deps.recallFrom().catch(() => null),
      ]);
    } catch (error) {
      loaded = false;
      gone = error instanceof ExtensionGoneError;
    }

    state = 'idle';
    if (!loaded) {
      compose.showError(
        gone
          ? `${TAB_LOST_TOUCH} Until then this window sends from your Gmail address.`
          : 'ehlo could not load its settings. This window will send from your Gmail address.',
        [],
      );
    } else if (loadingNoticeShown) {
      compose.clearError();
    }

    if (config.identities.length === 0) return;

    compose.knowSignatures(knownSignatures());
    gmailFromAtOpen = compose.gmailFrom();
    entries = currentEntries();
    const rememberedEntry = findEntry(entries, remembered);
    if (rememberedEntry) {
      selected = rememberedEntry.address;
      fromConfirmed = true;
    } else {
      selected = startingAddress();
    }
    if (!renderFromControl()) return;
    applySelection();

    compose.originalRecipients().then(
      (recipients) => {
        originalRecipients = recipients;
        recipientsKnown = true;
        if (fromConfirmed || closed) return;
        selected = startingAddress();
        applySelection();
        renderFromControl();
      },
      () => undefined,
    );
  }

  return { start };
}
