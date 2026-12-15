// The pictures for the Chrome Web Store listing. Each scene is drawn with the extension's own
// parts, the ones the site's demo uses, around made-up people and an example domain.
// scripts/store-images.mjs opens this page once per scene and takes its picture.
import { connectChecker } from '../site/client/checker';
import { createDemo, type Demo } from '../site/client/demo/view';
import { createDomainStore } from '../site/client/domain';
import { MARK } from '../site/layout';
import type { TxtLookup } from '../src/domain/domain-check';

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
