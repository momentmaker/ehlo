// The pictures for the Chrome Web Store listing and the README. Each scene is drawn with the
// extension's own parts, around made-up people and an example domain.
// scripts/store-images.mjs opens this page once per scene and takes its picture.
import { connectChecker } from '../site/client/checker';
import { createDemo, type Demo } from '../site/client/demo/view';
import { createDomainStore } from '../site/client/domain';
import { MARK } from '../site/layout';
import { DEFAULT_AGENT_SETTINGS } from '../src/batch/agent-settings';
import { newRecord } from '../src/batch/record';
import type { TxtLookup } from '../src/domain/domain-check';
import { buildReview, fingerprint } from '../src/review/review-model';
import { barView, letterView, railView } from '../src/review/review-view';
import type { Identity } from '../src/types';

// src/review/review.html, put in by scripts/store-images.mjs.
declare const REVIEW_PAGE: string;

const DOMAIN = 'yourdomain.com';
const NOW = Date.UTC(2026, 11, 14);
const BRAND = `<p class="shot-brand">${MARK}<span class="wordmark">ehlo</span></p>`;
const STRUCK = '<s>Send mail as</s>';

const scene = document.querySelector<HTMLElement>('#scene') ?? document.body;

function shot(name: string, headline: string, text: string): HTMLElement {
  document.body.className = `picture picture-${name}`;
  scene.innerHTML = `<section class="shot">
<div class="shot-copy">${BRAND}<h1>${headline}</h1><p class="shot-text">${text}</p></div>
<div class="shot-stage"></div>
<span class="postmark" aria-hidden="true"><b>ehlo</b><i>your own address</i></span>
</section>`;
  return scene.querySelector<HTMLElement>('.shot-stage') ?? scene;
}

// A compose window that stands still: its countdown moves only when a scene says so.
function compose(stage: HTMLElement): { demo: Demo; tick(): void } {
  const figure = document.createElement('figure');
  figure.className = 'compose';
  const mount = document.createElement('div');
  mount.className = 'compose-window';
  figure.append(mount);
  stage.append(figure);
  let tick = (): void => undefined;
  const demo = createDemo(mount, DOMAIN, {
    now: () => NOW,
    countdown: (seconds, onTick) => {
      let left = seconds;
      tick = () => {
        left -= 1;
        onTick(left);
      };
      return { cancel: () => undefined };
    },
    onUsed: () => undefined,
    onSent: () => undefined,
  });
  return { demo, tick: () => tick() };
}

function letGoOfFocus(): void {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

const SCENES: Record<string, () => void> = {
  from() {
    const stage = shot(
      'from',
      `Gmail is dropping ${STRUCK}.<br>Keep your address.`,
      "ehlo puts your own address back in Gmail's From. Pick it, press Send, done.",
    );
    compose(stage);
    stage.querySelector<HTMLElement>('.ehlo-from-button')?.click();
    // Taking the picture resizes the window, which closes the real list. A copy stays.
    const list = document.querySelector('.ehlo-from-list');
    if (list) document.body.append(list.cloneNode(true));
    letGoOfFocus();
  },

  send() {
    const stage = shot(
      'send',
      'Press Send as you always have.',
      'A few seconds to change your mind. Then your message leaves through your own Resend account.',
    );
    const { demo, tick } = compose(stage);
    demo.dispatch({ type: 'send' }, 'visitor');
    tick();
    letGoOfFocus();
  },

  signatures() {
    const stage = shot(
      'signatures',
      'A signature for every address.',
      'Each address has its own name, color and signature. Choose one, and the message follows.',
    );
    compose(stage);
    compose(stage).demo.dispatch({ type: 'choose', index: 2 }, 'visitor');
  },

  check() {
    const stage = shot(
      'check',
      'Know your mail will be trusted.',
      'ehlo checks the three records receivers look for, and says in plain words what to add when one is missing.',
    );
    stage.innerHTML = `<div class="shot-card">
<form class="checker" hidden><label for="check-domain">Your domain</label><input id="check-domain"><button class="btn primary" type="submit">Check domain</button></form>
<ul class="records"></ul>
<p class="checker-result" role="status"></p>
</div>`;
    const records: Record<string, string[]> = {
      [`resend._domainkey.${DOMAIN}`]: ['p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQC'],
      [`send.${DOMAIN}`]: ['v=spf1 include:amazonses.com ~all'],
    };
    const lookup: TxtLookup = (name) => Promise.resolve(records[name] ?? []);
    connectChecker(stage, createDomainStore(), { lookup, now: () => NOW });
    const box = stage.querySelector<HTMLInputElement>('#check-domain');
    if (box) box.value = DOMAIN;
    stage.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
  },

  yours() {
    const stage = shot(
      'yours',
      'Nothing between you and your mail.',
      'No server of ours. No Google sign-in. Your key stays in your browser, and every line is open source.',
    );
    stage.innerHTML = `<div class="shot-card">
<ul class="routes" role="list">
<li class="route"><span class="node">Your browser</span><span class="wire">your message, with your key</span><span class="node">Resend</span></li>
<li class="route dashed"><span class="node">Your browser</span><span class="wire">your domain's name, when you check</span><span class="node">Public DNS</span></li>
</ul>
<p class="caption">That is all of it.</p>
<ul class="facts">
<li><span class="dot own"></span>No ehlo server exists</li>
<li><span class="dot own"></span>Nothing is counted or tracked</li>
<li><span class="dot own"></span>MIT license, source on GitHub</li>
</ul>
</div>`;
  },

  // The review page itself, in a frame of its own because its styles are those of a whole page.
  review() {
    const stage = shot(
      'review',
      'An agent drafts.<br>You approve.',
      'Read each message, change or skip any, then press Send once. ehlo sends them one at a time, from your own address.',
    );
    const ada: Identity = {
      id: 'ada',
      gmailAccount: 'ada@gmail.com',
      address: `ada@${DOMAIN}`,
      displayName: 'Ada Lovelace',
      replyTo: null,
      isDefault: true,
      connectionId: 'resend',
      color: '#ff5a36',
      signatureHtml: `<div style="color:#5f5b52"><b>Ada Lovelace</b><br>${DOMAIN}</div>`,
    };
    const draft = (id: string, name: string, subject: string, body = 'Hello,') => ({
      id,
      from: ada.address,
      to: [{ name, address: `${id}@example.org` }],
      subject,
      body,
    });
    const record = newRecord(
      {
        id: 'picture',
        name: 'News of the engine',
        agent: 'your agent',
        messages: [
          draft(
            'grace',
            'Grace Hopper',
            'The engine runs',
            'Hi Grace,\n\nIn May you asked whether the engine would ever run. **It does**, since this morning.\n\nWould you like to see it on Thursday?',
          ),
          draft('alan', 'Alan Turing', 'Your puzzle'),
          draft('mary', 'Mary Somerville', 'Tea on Thursday?'),
          draft('charles', 'Charles Babbage', 'One more drawing'),
        ],
      },
      NOW,
    );
    const messages = record.messages.map((message) =>
      message.id === 'alan' ? { ...message, state: 'skipped' as const } : message,
    );
    const review = buildReview({
      record: { ...record, messages },
      context: {
        settings: DEFAULT_AGENT_SETTINGS,
        identities: [ada],
        copies: true,
        leftToday: 80,
      },
      read: new Set(messages.map(fingerprint)),
      selected: 'grace',
    });

    const page = document.createElement('iframe');
    page.className = 'shot-page';
    page.addEventListener('load', () => {
      const inside = page.contentDocument;
      const fill = (id: string, ...parts: (Node | string)[]): void =>
        inside?.getElementById(id)?.replaceChildren(...parts);
      fill('batch-name', record.name);
      fill('batch-from', `Drafted by ${record.agent}`);
      fill('rail', ...railView(review.rows, () => undefined));
      if (review.selected) {
        const actions = {
          onEdit: () => undefined,
          onSkip: () => undefined,
          onNext: () => undefined,
        };
        fill('letter', letterView(review.selected, { reviewing: true }, actions));
      }
      const pressed = {
        onSend: () => undefined,
        onTurnDown: () => undefined,
        onStop: () => undefined,
        onContinue: () => undefined,
        onLetGo: () => undefined,
      };
      fill('bar', ...barView(review.bar, pressed, NOW));
    });
    page.srcdoc = REVIEW_PAGE.replace(/<script.*<\/script>/, '').replace(
      '</head>',
      '<link rel="stylesheet" href="review-picture.css" /></head>',
    );
    stage.append(page);
  },

  tile() {
    document.body.className = 'picture picture-tile';
    scene.innerHTML = `<section class="tile">${BRAND}<h1>Keep your own address in Gmail's From.</h1><span class="dot own"></span></section>`;
  },

  marquee() {
    const stage = shot(
      'marquee',
      `Gmail is dropping ${STRUCK}. Keep your address.`,
      'Send from your own domain inside Gmail, through your own Resend account.',
    );
    compose(stage);
  },

  // The picture GitHub shows when the repository is shared: the marquee, at GitHub's size.
  social() {
    SCENES.marquee?.();
    document.body.classList.add('picture-social');
  },

  icon() {
    document.body.className = 'picture picture-icon';
    scene.innerHTML = MARK;
  },
};

SCENES[location.hash.slice(1)]?.();
