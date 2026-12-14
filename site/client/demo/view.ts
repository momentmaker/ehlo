import { createOverlay } from '../../../src/gmail/compose-ui';
import { createFromMenu } from '../../../src/gmail/from-menu';
import { createPageBanner } from '../../../src/gmail/page-banner';
import { createSendingChip } from '../../../src/gmail/sending-chip';
import { createSignatureBlock, type SignatureBlock } from '../../../src/gmail/signature-block';
import type { Countdown, startCountdown } from '../../../src/send/countdown';
import { signatureFragment } from '../../../src/signature/clean-signature';
import { el } from '../../../src/ui/dom';
import { demoCast, type Cast } from './cast';
import { startState, step, UNDO_SECONDS, type DemoEvent, type DemoState } from './model';

export type By = 'visitor' | 'play';

export interface DemoDeps {
  now(): number;
  countdown: typeof startCountdown;
  // The first time a visitor, not the demo itself, does something.
  onUsed(): void;
  // A message has gone, by whoever's hand.
  onSent(): void;
}

export interface Demo {
  dispatch(event: DemoEvent, by: By): void;
  // The window has left the screen: no countdown and no notice is left running behind it.
  rest(): void;
  setDomain(domain: string): void;
  state(): DemoState;
}

function row(label: string, value: string): HTMLElement {
  return el('div', { class: 'compose-row' }, [
    el('span', { class: 'compose-label', text: label }),
    value,
  ]);
}

// A mock window around the extension's real parts: the From list, the marker beside Send, the
// countdown, the signature block and the notice are the ones that run in Gmail.
export function createDemo(mount: HTMLElement, domain: string, deps: DemoDeps): Demo {
  const doc = mount.ownerDocument;
  const menu = createFromMenu(doc);
  const chip = createSendingChip(mount);
  const overlay = createOverlay(mount);
  const banner = createPageBanner(doc);
  const body = el('div', { class: 'demo-body' });
  const send = el('div', {
    class: 'compose-send',
    text: 'Send',
    attrs: { role: 'button', tabindex: '0' },
  });
  // The marker finds its place by the shape of Gmail's own toolbar, so the mock has that shape.
  const foot = el('div', { class: 'compose-foot IZ' }, [
    el('div', { class: 'Up' }, [el('div', {}, [send])]),
  ]);

  mount.setAttribute('role', 'group');
  mount.setAttribute('aria-label', 'A compose window you can try');
  mount.classList.add('demo');
  mount.replaceChildren(
    el('div', { class: 'compose-title', text: 'New Message' }),
    el('div', { class: 'compose-row' }, [
      el('span', { class: 'compose-label', text: 'From' }),
      menu.element,
    ]),
    row('To', 'grace@example.org'),
    row('Subject', 'Friday'),
    body,
    foot,
  );

  let state = startState();
  let cast: Cast = demoCast(domain, deps.now());
  let signature: SignatureBlock;
  let timer: Countdown | null = null;
  let used = false;
  let noticeKey: string | null = null;

  function writeMessage(): void {
    const gmails = el('div', {
      class: 'gmail_signature',
      attrs: { 'data-smartmail': 'gmail_signature' },
    });
    gmails.append(signatureFragment(cast.gmailSignature, doc));
    body.replaceChildren(el('div', { text: 'See you then.' }), el('div', {}, [el('br')]), gmails);
    signature = createSignatureBlock({
      body: () => body,
      gmailFrom: () => cast.gmailAccount,
      onGmailSignature: () => undefined,
      now: deps.now,
    });
    signature.know({
      ehlo: cast.identities.map((one) => one.signatureHtml ?? ''),
      gmail: [cast.gmailSignature],
    });
  }

  function showNotice(): void {
    const entry = cast.entries[state.selected];
    const key = `sent-${state.sends}`;
    if (noticeKey === key) return;
    noticeKey = key;
    const again = (): void => dispatch({ type: 'again' }, 'visitor');
    banner.show(
      key,
      entry.route === 'ehlo'
        ? `Sent as ${entry.address}.`
        : 'Gmail sent this one itself, as before.',
      {
        kind: 'done',
        emphasis: [entry.address],
        actions: [{ label: 'Send again', run: again }],
        onDismiss: again,
        ...(entry.color === null ? {} : { color: entry.color }),
      },
    );
  }

  function hideNotice(): void {
    if (noticeKey !== null) banner.hide(noticeKey);
    noticeKey = null;
  }

  function render(): void {
    const entry = cast.entries[state.selected];
    const identity = cast.identities.find((one) => one.address === entry.address);
    menu.update(cast.entries, entry.address, {
      onChange: (address) =>
        dispatch(
          { type: 'choose', index: cast.entries.findIndex((one) => one.address === address) },
          'visitor',
        ),
      onSetup: () => undefined,
    });
    signature.set(identity?.signatureHtml ?? null);
    if (identity)
      chip.show({
        address: identity.address,
        name: identity.displayName,
        via: identity.providerLabel,
        color: identity.color,
      });
    else chip.hide();
    send.setAttribute('aria-disabled', String(state.phase !== 'writing'));

    if (state.phase === 'counting')
      overlay.show({
        text: `Sending as ${entry.address} in ${state.remaining}s`,
        countdown: { total: UNDO_SECONDS, remaining: state.remaining },
        onCancel: () => dispatch({ type: 'cancel' }, 'visitor'),
        ...(entry.color === null ? {} : { color: entry.color }),
      });
    else overlay.hide();

    if (state.phase === 'sent') showNotice();
    else hideNotice();
  }

  function dispatch(event: DemoEvent, by: By): void {
    const before = state;
    const next = step(before, event);
    if (next === before) return;
    if (by === 'visitor' && !used) {
      used = true;
      deps.onUsed();
    }
    state = next;

    const tick = (): void => dispatch({ type: 'tick' }, by);
    if (before.phase !== 'counting' && next.phase === 'counting')
      timer = deps.countdown(UNDO_SECONDS, tick, tick);
    if (before.phase === 'counting' && next.phase !== 'counting') {
      timer?.cancel();
      timer = null;
    }

    const quiet = by === 'play';
    const focused = doc.activeElement;
    // Asked before the window is redrawn: the overlay that holds the focus is about to go.
    const wasHere = focused === null || focused === doc.body || mount.contains(focused);
    const view = doc.defaultView;
    const at = { x: view?.scrollX ?? 0, y: view?.scrollY ?? 0 };
    // While the demo draws itself nothing in it may take focus. Browsers that know "inert"
    // then never move it; for the others it is put back below.
    if (quiet) mount.setAttribute('inert', '');
    render();
    mount.removeAttribute('inert');
    // The real parts announce themselves to screen readers, which is right for a visitor's own
    // send and wrong for a demo that sends by itself every twenty seconds.
    for (const spoken of [
      ...mount.querySelectorAll('.ehlo-overlay'),
      ...doc.querySelectorAll('.ehlo-banner'),
    ]) {
      if (quiet) spoken.setAttribute('aria-live', 'off');
      else spoken.removeAttribute('aria-live');
    }
    // The real overlay takes the keyboard's focus when it appears. While the demo plays itself
    // that would pull a reader away from wherever they are, so focus goes back.
    if (by === 'play' && doc.activeElement !== focused) {
      if (focused instanceof HTMLElement && focused !== doc.body)
        focused.focus({ preventScroll: true });
      else if (doc.activeElement instanceof HTMLElement) doc.activeElement.blur();
    }
    // Taking focus also scrolls to what took it. A page that plays by itself must never move
    // under someone who is reading further down.
    if (by === 'play' && view && (view.scrollX !== at.x || view.scrollY !== at.y))
      view.scrollTo(at.x, at.y);
    // The overlay took the focus with it when it left. A visitor who was still in the window
    // gets it back on Send; one who has moved on is left where they are.
    if (by === 'visitor' && wasHere && before.phase === 'counting' && next.phase !== 'counting')
      send.focus({ preventScroll: true });
    if (next.sends > before.sends) deps.onSent();
  }

  send.addEventListener('click', () => dispatch({ type: 'send' }, 'visitor'));
  send.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    dispatch({ type: 'send' }, 'visitor');
  });

  // The real list is fixed to the screen, as in Gmail, where the window under it never scrolls.
  doc.defaultView?.addEventListener('scroll', () => menu.close(), { passive: true });

  writeMessage();
  render();

  return {
    dispatch,
    rest() {
      dispatch({ type: 'cancel' }, 'play');
      dispatch({ type: 'again' }, 'play');
    },
    setDomain(next) {
      timer?.cancel();
      timer = null;
      // A countdown or a notice names an address that no longer exists.
      state = { ...state, phase: 'writing', remaining: 0 };
      cast = demoCast(next, deps.now());
      writeMessage();
      render();
    },
    state: () => state,
  };
}
