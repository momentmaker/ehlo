import type { SiteConfig } from './config';
import { DATE_STATES, dateState, type DateState } from './dates';
import { escapeHtml } from './html';
import { installButton, type Page } from './layout';
import { permissionList, type Manifest } from './permissions';
import { visitEvent } from './policy';

export interface HomeInput {
  now: number;
  manifest: Manifest;
  site: SiteConfig;
}

const STRUCK = '<s>Send mail as</s>';
const SEND_AS = 'Gmail\'s "Send mail as"';

// An example address the "Make it yours" box can rewrite. The % is where the domain goes.
function yours(template: string, tag = 'span'): string {
  return `<${tag} data-with-domain="${template}">${template.replaceAll('%', 'yourdomain.com')}</${tag}>`;
}

const EXAMPLE = yours('you@%', 'code');

// All three texts are in the page. The one for the day of the build is shown, and the page's
// script shows the one for the visitor's clock.
function dated(current: DateState, texts: Record<DateState, string>): string {
  return DATE_STATES.map(
    (state) =>
      `<span data-when="${state}"${state === current ? '' : ' hidden'}>${texts[state]}</span>`,
  ).join('');
}

function guideLink(site: SiteConfig, href: string, text: string, classes = ''): string {
  const attribute = classes === '' ? '' : ` class="${classes}"`;
  return `<a${attribute} href="${href}"${visitEvent(site, 'guide opened')}>${text}</a>`;
}

// A still picture, for visitors without scripts. With scripts the working demo takes its place.
const COMPOSE = `<figure class="compose">
<div class="compose-window" role="img" aria-label="A Gmail compose window with ehlo. From is set to Ada Lovelace, ada@yourdomain.com, sent by ehlo through Resend. Beside the Send button a marker reads: as ada@yourdomain.com.">
<div class="compose-title">New Message</div>
<div class="compose-row"><span class="compose-label">From</span><span class="compose-from"><span class="dot own"></span>Ada Lovelace &lt;${yours('ada@%')}&gt;<small>ehlo · Resend</small></span></div>
<div class="compose-row"><span class="compose-label">To</span>grace@example.org</div>
<div class="compose-row"><span class="compose-label">Subject</span>Friday</div>
<div class="compose-body"><p>See you then.</p><p class="compose-signature"><b>Ada Lovelace</b><br>${yours('%')}</p></div>
<div class="compose-foot"><span class="compose-send">Send</span><span class="compose-chip"><span class="dot own"></span>as ${yours('ada@%')}</span></div>
</div>
<figcaption class="muted">What ehlo adds to Gmail: one From control, and a marker beside Send.</figcaption>
<noscript><p class="muted">With scripts on, this picture is a demo you can try.</p></noscript>
</figure>`;

function hero(current: DateState, site: SiteConfig): string {
  return `<section class="band hero" id="top">
<div class="hero-text">
<h1>${dated(current, {
    before: `Gmail is dropping ${STRUCK}. Keep your address.`,
    during: `Gmail is dropping ${STRUCK} this month. Keep your address.`,
    after: `Gmail dropped ${STRUCK}. Get your address back.`,
  })}</h1>
<p class="lead">ehlo puts your own address back in Gmail's From and sends through your own Resend account. No server of ours. No Google sign-in. Every line is public.</p>
<p class="actions">${installButton(site)}<a class="btn" href="${escapeHtml(site.repoUrl)}">Read the source</a></p>
<p class="yours" hidden><label for="your-domain">Make it yours</label><input id="your-domain" type="text" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="253" placeholder="yourdomain.com"><span class="yours-note muted" role="status"></span></p>
<p class="date-line"><span class="dot own"></span>${dated(current, {
    before: '<span data-days>Starting in January 2027</span>',
    during: 'Happening this month',
    after: 'Gone since January 2027. Back in about fifteen minutes.',
  })}</p>
</div>
${COMPOSE}
</section>`;
}

function changing(current: DateState): string {
  const lets = `${SEND_AS} lets you write from an address on your own domain, such as ${EXAMPLE}, without leaving Gmail.`;
  return `<section class="band narrow" id="changing">
<h2>${dated(current, {
    before: 'What is changing in January 2027',
    during: 'What is changing this month',
    after: 'What changed in January 2027',
  })}</h2>
<p>${dated(current, {
    before: `${lets} In January 2027 that will stop for every address Google does not host.`,
    during: `${lets} This month that is stopping for every address Google does not host.`,
    after: `Did your address stop sending from Gmail? Here is why, and the fix. ${SEND_AS} let you write from an address on your own domain, such as ${EXAMPLE}, without leaving Gmail. In January 2027 Gmail removed it for every address Google does not host.`,
  })}</p>
<p>It is about sending only. Mail to your address still reaches Gmail the way it does today, through whatever forwards it there. Only choosing that address in From is affected.</p>
<p>ehlo puts that choice back. It adds one From control to Gmail's compose window, and when you pick your own address it hands the message to <a href="https://resend.com">Resend</a>, a mail service, under an account that is yours. Nothing passes through a server of ours, because there is none.</p>
</section>`;
}

function how(site: SiteConfig): string {
  return `<section class="band" id="how">
<h2>How it works</h2>
<p class="lead">Three steps, once.</p>
<p class="receiving muted">ehlo only sends. Replies reach Gmail through your domain's email forwarding, which you already have if you used "Send mail as". ${guideLink(site, '/guide/#before-you-start-replies-have-to-reach-you', 'Check that first')}</p>
<ol class="steps" role="list">
<li><h3>Verify your domain in Resend</h3><p>Add a few DNS records, so that Resend may send for your domain and receivers can check that it does.</p>${guideLink(site, '/guide/#1-verify-your-domain-in-resend', 'Step 1 in the guide')}</li>
<li><h3>Make a key that can only send</h3><p>A Resend key limited to sending from your domain. It stays in your browser and is never given to Gmail's page.</p>${guideLink(site, '/guide/#2-create-a-key-that-can-only-send', 'Step 2 in the guide')}</li>
<li><h3>Pick your address in From</h3><p>Install ehlo, add your address, and choose it in Gmail's compose window. Then press Send as you always have.</p>${guideLink(site, '/guide/#5-use-it', 'Using it, in the guide')}</li>
</ol>
<div class="assistant">
<h3>Rather be walked through it?</h3>
<p>Give this to an AI assistant. It points the assistant at instructions written for it, which tell it to go one step at a time, never to ask for your key, and not to make up DNS values.</p>
<pre><code>Help me set up ehlo, a Chrome extension that keeps my own address in Gmail's From. First read ${escapeHtml(site.origin)}/llms-full.txt and follow its instructions for assistants. My domain is ${yours('%')}.</code></pre>
<button class="btn" type="button" data-copy hidden>Copy</button>
<span class="copy-note muted" role="status"></span>
</div>
</section>`;
}

function check(site: SiteConfig): string {
  return `<section class="band" id="check">
<h2>Check your domain</h2>
<p class="lead">Mail from your address is trusted when three records can be seen from the outside. ehlo looks for all three.</p>
<form class="checker" hidden novalidate>
<label for="check-domain">Your domain</label>
<input id="check-domain" type="text" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="253" placeholder="yourdomain.com">
<button class="btn primary" type="submit"${visitEvent(site, 'domain checked')}>Check domain</button>
<p class="muted checker-note">The lookups go from this browser to Google's public DNS service. They carry the domain's name and nothing else, and are made only when you press the button.</p>
</form>
<noscript><p class="muted">The check on this page needs scripts. The same check is in ehlo's options.</p></noscript>
<ul class="records" role="list">
<li><span class="chip plain">DKIM</span><code>resend._domainkey</code><span>Lets a receiver check that Resend may sign mail for your domain.</span></li>
<li><span class="chip plain">SPF</span><code>send</code><span>Says which servers may send for you, and where a message that bounces returns to.</span></li>
<li><span class="chip plain">DMARC</span><code>_dmarc</code><span>Tells receivers that your domain has a policy. Without it, mail from an address they have not seen before lands in spam more often.</span></li>
</ul>
<p class="checker-result" role="status"></p>
<p>In ehlo's options, <b>Check domain</b> on an address's card shows which of the three the outside world can see, and what to add for one that is missing. ${guideLink(site, '/guide/#1-verify-your-domain-in-resend', 'How to add the records')}</p>
</section>`;
}

const FEATURES = `<section class="band" id="features">
<h2>What you get</h2>
<ul class="features" role="list">
<li><h3>A signature per address</h3><p>Each address has its own, and it takes the place of Gmail's when you choose that address.</p></li>
<li><h3>A copy of everything you send</h3><p>Kept in Gmail under "Sent with ehlo". A filter you import once keeps the copies out of your inbox.</p></li>
<li><h3>A few seconds to cancel</h3><p>A send waits a few seconds first, as many as you choose. Cancel with a click or the Escape key.</p></li>
<li><h3>A color per address</h3><p>In the From list, beside Send and during the send, so you see which address a message leaves as.</p></li>
<li><h3>Several Gmail accounts</h3><p>Each account has its own addresses, and a second domain can have its own key.</p></li>
</ul>
</section>`;

function leaves(manifest: Manifest): string {
  const permissions = permissionList(manifest)
    .map(
      ({ name, sentence }) =>
        `<div><dt><code>${escapeHtml(name)}</code></dt><dd>${escapeHtml(sentence)}</dd></div>`,
    )
    .join('\n');
  return `<section class="band" id="leaves">
<h2>What leaves your browser</h2>
<ul class="routes" role="list">
<li class="route"><span class="node">Your browser</span><span class="wire"><span class="visually-hidden">sends </span>your message, with your key<span class="visually-hidden"> to</span></span><span class="node">Resend</span></li>
<li class="route dashed"><span class="node">Your browser</span><span class="wire"><span class="visually-hidden">sends </span>your domain's name, only when you press Check domain<span class="visually-hidden"> to</span></span><span class="node">Google's public DNS</span></li>
</ul>
<p class="caption">That is all of it. There is no ehlo server, and the extension counts nothing.</p>
<h3>What ehlo asks Chrome for</h3>
<dl class="permissions">
${permissions}
</dl>
<p><a href="/privacy/">The privacy page</a> says the same at length.</p>
</section>`;
}

function source(site: SiteConfig): string {
  return `<section class="band narrow" id="source">
<h2>Open source</h2>
<p>Every line of ehlo is <a href="${escapeHtml(site.repoUrl)}">public on GitHub</a> under the MIT license. Read it, build it yourself, or change it.</p>
<p>A published zip can be checked against the source: build the tagged commit with <code>npm ci &amp;&amp; npm run package</code> and compare the files.</p>
</section>`;
}

function arrival(site: SiteConfig): string {
  return `<section class="band arrival" id="install">
<h2>Your address, back in From.</h2>
<p class="lead">Install ehlo, follow the guide, and send yourself a test.</p>
<div class="inbox">
<p class="inbox-row"><span class="dot own"></span><b>Ada Lovelace</b><span>Friday</span><span class="muted">See you then.</span></p>
<div class="letter"><p class="muted">From Ada Lovelace &lt;${yours('ada@%')}&gt;</p><p>See you then.</p><p class="compose-signature"><b>Ada Lovelace</b><br>${yours('%')}</p></div>
</div>
<p class="actions">${installButton(site)}${guideLink(site, '/guide/', 'Read the guide', 'btn')}</p>
</section>`;
}

export function homePage(input: HomeInput): Page {
  const current = dateState(input.now);
  const description =
    current === 'after'
      ? 'Gmail dropped "Send mail as" in January 2027. ehlo is an open-source Chrome extension that puts your own address back in Gmail\'s From, sending through your own Resend account.'
      : 'Gmail is dropping "Send mail as" in January 2027. ehlo is an open-source Chrome extension that keeps your own address in Gmail\'s From, sending through your own Resend account.';
  return {
    path: '/',
    title: "ehlo: keep your own address in Gmail's From",
    description,
    styles: ['/assets/home.css'],
    scripts: ['/assets/home.js'],
    body: [
      hero(current, input.site),
      changing(current),
      how(input.site),
      check(input.site),
      FEATURES,
      leaves(input.manifest),
      source(input.site),
      arrival(input.site),
    ].join('\n'),
  };
}
