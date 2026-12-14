// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ComposeHandle } from '../send/compose-handle';
import { createSendFlow } from '../send/send-flow';
import { draftWith, GMAIL, WORK } from '../testing/fixtures';
import type { ComposeConfig } from '../types';
import { createSignatureBlock } from './signature-block';

// The send flow and the signature block together, against a page that behaves as Gmail does:
// the two are tested apart elsewhere, and what goes wrong between them shows only here.

const ALIAS = 'old@elsewhere.org';
const MAIN_SIGNATURE = '<div dir="ltr">Ada, from Gmail</div>';
const ALIAS_SIGNATURE = '<div dir="ltr">Ada, old address</div>';
const WORK_SIGNATURE = '<div>Ada at Work</div>';
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  document.body.replaceChildren();
});

interface Page {
  // The signature Gmail has for each of its addresses. Gmail swaps them when its From changes,
  // but only over a signature of its own.
  gmailSignatures: Record<string, string>;
  identities: ComposeConfig['identities'];
  known?: string[];
}

async function open(page: Page) {
  const body = document.createElement('div');
  const first = page.gmailSignatures[GMAIL];
  body.innerHTML =
    '<div><br></div>' +
    (first === undefined
      ? ''
      : `<div class="gmail_signature" data-smartmail="gmail_signature">${first}</div>`);
  document.body.append(body);
  const block = () => body.querySelector('[data-smartmail="gmail_signature"]');

  let gmailFrom = GMAIL;
  const reported = vi.fn<(address: string, html: string) => void>();
  const signature = createSignatureBlock({
    body: () => body,
    gmailFrom: () => gmailFrom,
    onGmailSignature: reported,
    now: () => 0,
  });
  let fromChanged: (address: string) => void = () => undefined;
  let choose: (address: string) => void = () => undefined;

  const handle: ComposeHandle = {
    isReply: () => false,
    originalRecipients: async () => [],
    readDraft: async () => draftWith(),
    replyContext: async () => ({ messageId: '<m@x>', inReplyTo: null, references: null }),
    onSendRequested: () => undefined,
    showFromControl: (_entries, _selected, handlers) => {
      choose = handlers.onChange;
    },
    gmailFromChoices: () =>
      Object.keys(page.gmailSignatures).map((address) => ({ address, name: 'Ada' })),
    gmailFrom: () => gmailFrom,
    setGmailFrom: (address) => {
      if (address === gmailFrom) return true;
      signature.whileGmailActs(() => {
        const holdsGmails = Object.values(page.gmailSignatures).includes(block()?.innerHTML ?? '');
        gmailFrom = address;
        const next = page.gmailSignatures[address];
        if (holdsGmails && next !== undefined) (block() as Element).innerHTML = next;
      });
      // Gmail reports a change of From a moment later, to the window first and then to the flow.
      queueMicrotask(() => {
        signature.gmailActed();
        fromChanged(address);
      });
      return true;
    },
    onGmailFromChanged: (handler) => {
      fromChanged = handler;
    },
    showSendingAs: () => undefined,
    knowSignatures: (known) => signature.know(known),
    setSignature: (html) => signature.set(html),
    showOverlay: () => undefined,
    showError: () => undefined,
    clearError: () => undefined,
    sendWithGmail: () => undefined,
    discardAndClose: () => undefined,
    onClosed: () => undefined,
  };

  await createSendFlow({
    compose: handle,
    gmailAccount: GMAIL,
    loadConfig: async () => ({
      identities: page.identities,
      settings: { undoSeconds: 0, blindCopy: false },
      dismissedNudges: [],
      gmailSignatures: page.known ?? [],
    }),
    wasDraftSent: async () => false,
    send: async () => ({ ok: true, providerId: 're_1' }),
    startCountdown: () => ({ cancel: () => undefined }),
    newIdempotencyKey: () => 'key',
    recallFrom: async () => null,
    rememberFrom: () => undefined,
    notify: () => undefined,
    now: () => Date.UTC(2026, 11, 14),
    openSetup: () => undefined,
  }).start();
  await settle();

  return {
    shown: () => block()?.innerHTML ?? null,
    reported,
    choose: async (address: string) => {
      choose(address);
      await settle();
    },
  };
}

describe('a window in an account whose ehlo signature is the one Gmail uses', () => {
  const page: Page = {
    gmailSignatures: { [GMAIL]: '<div dir="ltr">Ada at Work</div>' },
    identities: [{ ...WORK, signatureHtml: WORK_SIGNATURE }],
  };

  it('opens with Gmail’s signature still in it', async () => {
    const window = await open(page);
    expect(window.shown()).toBe('<div dir="ltr">Ada at Work</div>');
  });

  it('still has it after a visit to the ehlo address', async () => {
    const window = await open(page);
    await window.choose(WORK.address);
    await window.choose(GMAIL);
    expect(window.shown()).toBe('<div dir="ltr">Ada at Work</div>');
  });
});

describe('a window in an account with one Gmail signature for every address', () => {
  const page: Page = {
    gmailSignatures: { [GMAIL]: MAIN_SIGNATURE, [ALIAS]: MAIN_SIGNATURE },
    identities: [{ ...WORK, signatureHtml: WORK_SIGNATURE }],
  };

  it('does not record the main signature as the alias’s when ehlo put it back', async () => {
    const window = await open({ ...page, gmailSignatures: { [GMAIL]: MAIN_SIGNATURE } });
    await window.choose(WORK.address);
    expect(window.shown()).toBe(WORK_SIGNATURE);
    await window.choose(GMAIL);
    expect(window.shown()).toBe(MAIN_SIGNATURE);
    expect(window.reported.mock.calls).toEqual([[GMAIL, MAIN_SIGNATURE]]);
  });

  it('shows Gmail’s signature again under another Gmail address', async () => {
    const window = await open(page);
    await window.choose(WORK.address);
    await window.choose(ALIAS);
    expect(window.shown()).toBe(MAIN_SIGNATURE);
  });
});

describe('a window in an account with a Gmail signature per address', () => {
  const page: Page = {
    gmailSignatures: { [GMAIL]: MAIN_SIGNATURE, [WORK.address]: ALIAS_SIGNATURE },
    identities: [{ ...WORK, signatureHtml: WORK_SIGNATURE }],
  };

  it('shows ehlo’s signature for an address Gmail also has one for', async () => {
    const window = await open(page);
    await window.choose(WORK.address);
    expect(window.shown()).toBe(WORK_SIGNATURE);
  });

  it('is back on the main address’s signature when the main address is chosen again', async () => {
    const window = await open(page);
    await window.choose(WORK.address);
    await window.choose(GMAIL);
    expect(window.shown()).toBe(MAIN_SIGNATURE);
  });

  it('records each of Gmail’s signatures for the address it belongs to', async () => {
    const window = await open(page);
    await window.choose(WORK.address);
    await window.choose(GMAIL);
    const byAddress = Object.fromEntries(window.reported.mock.calls);
    expect(byAddress).toEqual({ [GMAIL]: MAIN_SIGNATURE, [WORK.address]: ALIAS_SIGNATURE });
  });
});
