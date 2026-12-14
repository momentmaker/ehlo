import type { KnownSignatures } from '../send/compose-handle';
import { MAX_SIGNATURE_HTML } from '../settings/schema';
import {
  BLANK_SIGNATURE_KEY,
  cleanSignature,
  isBlankSignature,
  keyOfElement,
  keyOfSignature,
  signatureFragment,
} from '../signature/clean-signature';

const BLOCK = '[data-smartmail="gmail_signature"]';
const QUOTE = '.gmail_quote';
const NOT_THE_USERS_TEXT = `${BLOCK}, ${QUOTE}, .gmail_signature_prefix`;
const ELEMENT = 1;
const TEXT = 3;
// Gmail reports a change of From within a moment. A report that comes later belongs to some
// other change, and what the block holds by then may be the user's own edit.
const REPORT_WINDOW_MS = 2_000;

export interface SignatureBlockDeps {
  body(): HTMLElement;
  // The address Gmail is set to send from right now.
  gmailFrom(): string;
  // Gmail put this signature, cleaned, in a message for this address.
  onGmailSignature(address: string, html: string): void;
  now(): number;
}

// No method throws: a signature that cannot be changed is left as it is.
export interface SignatureBlock {
  // Which signatures may be replaced. The first call also notes what the window opened with.
  know(known: KnownSignatures): void;
  // Null puts back what was there before ehlo first changed the block.
  set(html: string | null): void;
  // Runs a change of Gmail's From, and notes the signature Gmail puts in because of it.
  whileGmailActs(act: () => void): void;
  // Gmail has finished changing its From. It may have changed the signature only now.
  gmailActed(): void;
}

type Before = { kind: 'absent' } | { kind: 'content'; nodes: Node[]; key: string };

function ownBlock(body: HTMLElement): HTMLElement | null {
  for (const candidate of body.querySelectorAll<HTMLElement>(BLOCK)) {
    if (candidate.closest(QUOTE) === null) return candidate;
  }
  return null;
}

// Read from the page as it is. A cleaned copy would leave out what a signature may not hold, and
// what the user added to the block would then read as not being there.
function keyOf(block: HTMLElement | null): string {
  return block === null ? BLANK_SIGNATURE_KEY : keyOfElement(block);
}

function isUsersWriting(node: Node): boolean {
  if (node.nodeType === TEXT) return (node.nodeValue ?? '').trim() !== '';
  if (node.nodeType !== ELEMENT) return false;
  const element = node as Element;
  if (element.matches(NOT_THE_USERS_TEXT)) return false;
  if (element.localName === 'img') return true;
  return [...element.childNodes].some(isUsersWriting);
}

function attempt<T>(what: string, work: () => T): T | null {
  try {
    return work();
  } catch (error) {
    console.warn(`ehlo: could not ${what}`, error);
    return null;
  }
}

export function createSignatureBlock(deps: SignatureBlockDeps): SignatureBlock {
  let ehlos = new Set<string>();
  let gmails = new Set<string>();
  const gmailPutHere = new Set<string>();
  let lastPut: string | null = null;
  let before: Before | null = null;
  let added: { block: HTMLElement; spacer: HTMLElement } | null = null;
  let opened = false;
  let keyBeforeGmailActed: string | null = null;
  let gmailActedAt = 0;

  const isEhlos = (key: string): boolean => key === lastPut || ehlos.has(key);
  const isGmails = (key: string): boolean => gmailPutHere.has(key) || gmails.has(key);
  const wasThereBefore = (key: string): boolean => before?.kind === 'content' && before.key === key;
  const mayReplace = (key: string): boolean =>
    key === BLANK_SIGNATURE_KEY || isEhlos(key) || isGmails(key) || wasThereBefore(key);

  function keysOf(signatures: string[]): Set<string> {
    const keys = new Set(signatures.map(keyOfSignature));
    keys.delete(BLANK_SIGNATURE_KEY);
    return keys;
  }

  // Noted even when it says the same as one of ehlo's signatures, as it does for anyone who
  // gave ehlo the signature they use in Gmail: taking it for ehlo's alone would end in removing
  // Gmail's own signature from the message.
  function noteGmailPut(block: HTMLElement): void {
    const key = keyOf(block);
    if (key === BLANK_SIGNATURE_KEY) return;
    gmailPutHere.add(key);
    const html = cleanSignature(block.innerHTML);
    // Reported only when cleaning lost nothing, or what is kept would not be what Gmail uses.
    if (html.length <= MAX_SIGNATURE_HTML && keyOfSignature(html) === key) {
      deps.onGmailSignature(deps.gmailFrom(), html);
    }
  }

  // Only a window nobody has written in shows what Gmail itself put there.
  function noteOpening(): void {
    const body = deps.body();
    const block = ownBlock(body);
    if (block === null || [...body.childNodes].some(isUsersWriting)) return;
    noteGmailPut(block);
  }

  function noteIfGmailChanged(was: string): void {
    const block = ownBlock(deps.body());
    if (block === null) return;
    if (keyOf(block) !== was) noteGmailPut(block);
  }

  // Marked as Gmail marks its own, so that Gmail and a later visit of ehlo both find it again.
  function addBlock(body: HTMLElement): HTMLElement {
    const doc = body.ownerDocument;
    const spacer = doc.createElement('div');
    spacer.appendChild(doc.createElement('br'));
    const block = doc.createElement('div');
    block.className = 'gmail_signature';
    block.setAttribute('data-smartmail', 'gmail_signature');
    block.setAttribute('dir', 'ltr');
    let quote: Element | null = body.querySelector(QUOTE);
    while (quote !== null && quote.parentElement !== body) quote = quote.parentElement;
    body.insertBefore(spacer, quote);
    body.insertBefore(block, quote);
    added = { block, spacer };
    if (before === null) before = { kind: 'absent' };
    return block;
  }

  function put(html: string): void {
    const body = deps.body();
    const wanted = keyOfSignature(html);
    let block = ownBlock(body);
    if (block === null) {
      block = addBlock(body);
    } else {
      const current = keyOf(block);
      if (current === wanted || !mayReplace(current)) return;
      const onlyEhlos = isEhlos(current) && !isGmails(current);
      if (before === null && !onlyEhlos) {
        before = {
          kind: 'content',
          nodes: [...block.childNodes].map((node) => node.cloneNode(true)),
          key: current,
        };
      }
    }
    block.replaceChildren(signatureFragment(html, body.ownerDocument));
    lastPut = wanted;
  }

  function putBack(): void {
    const block = ownBlock(deps.body());
    if (block === null) return;
    const current = keyOf(block);
    if (current === BLANK_SIGNATURE_KEY || !isEhlos(current)) return;
    if (before === null) {
      if (!isGmails(current)) block.replaceChildren();
      return;
    }
    if (before.kind === 'absent') {
      if (added?.spacer.isConnected && (added.spacer.textContent ?? '') === '') {
        added.spacer.remove();
      }
      block.remove();
      added = null;
      before = null;
      return;
    }
    if (before.key !== current) {
      block.replaceChildren(...before.nodes.map((node) => node.cloneNode(true)));
    }
  }

  return {
    know(known) {
      attempt('read the signatures', () => {
        ehlos = keysOf(known.ehlo);
        gmails = keysOf(known.gmail);
        if (opened) return;
        opened = true;
        noteOpening();
      });
    },

    set(html) {
      attempt('change the signature', () => {
        if (html === null || isBlankSignature(html)) putBack();
        else put(html);
        // What ehlo itself just wrote must not be taken for Gmail's doing when Gmail reports back.
        if (keyBeforeGmailActed !== null) keyBeforeGmailActed = keyOf(ownBlock(deps.body()));
      });
    },

    whileGmailActs(act) {
      const was = attempt('read the signature', () => keyOf(ownBlock(deps.body())));
      act();
      keyBeforeGmailActed = was;
      gmailActedAt = deps.now();
      if (was !== null) attempt('read the signature', () => noteIfGmailChanged(was));
    },

    gmailActed() {
      const was = deps.now() - gmailActedAt <= REPORT_WINDOW_MS ? keyBeforeGmailActed : null;
      keyBeforeGmailActed = null;
      if (was !== null) attempt('read the signature', () => noteIfGmailChanged(was));
    },
  };
}
