import type { SiteConfig } from './config';
import { escapeHtml } from './html';
import type { Page } from './layout';
import { countsVisits } from './policy';

// Change this whenever the words below change.
export const PRIVACY_UPDATED = 'December 28, 2026';

function counted(site: SiteConfig): string {
  const host = escapeHtml(new URL(site.umamiScriptUrl).host);
  return `<p>Visits are counted with <a href="https://umami.is">Umami</a>, an open-source counter that uses no cookies and stores nothing on your device. It is the project's own installation, at <code>${host}</code>, not a service shared with others. For each page opened it records the page, the site you came from, and your browser, system, screen size, language and country. It does not store your IP address, and it cannot follow you to another site. It also counts presses of the install button and of links to the guide, by name only. If your browser sends Do Not Track, nothing is counted.</p>`;
}

const UNCOUNTED = '<p>Visits are not counted.</p>';

export function privacyPage(site: SiteConfig): Page {
  const repo = escapeHtml(site.repoUrl);
  return {
    path: '/privacy/',
    title: 'Privacy · ehlo',
    description:
      'What leaves your browser when you use ehlo, what is kept and where, and what this website records.',
    body: `<section class="band narrow">
<article class="prose">
<h1>Privacy</h1>
<p class="muted">Last changed ${PRIVACY_UPDATED}.</p>
<p>ehlo is a browser extension with no server behind it. The people who make it receive nothing from it: no message, no address, no key, and no count of who uses it.</p>
<h2 id="extension">The extension</h2>
<h3>What leaves your browser</h3>
<ul>
<li><b>The messages you send from your own address</b> go to Resend (<code>api.resend.com</code>) with your own Resend key, so that Resend can deliver them. That is their recipients, their text and their attachments. Unless you turn it off, each message also carries your own Gmail address as a hidden recipient, so that a copy reaches your mailbox. Resend handles them under <a href="https://resend.com/legal/privacy-policy">its own privacy policy</a>.</li>
<li><b>Your domain's name</b> goes to Google's public DNS service (<code>dns.google</code>), only when you press Check domain. No address, key or message goes with it.</li>
<li><b>Nothing else.</b> ehlo uses the InboxSDK library to find Gmail's compose windows, and blocks that library's own reports to its maker.</li>
</ul>
<p>To send your attachments, ehlo fetches them from Gmail inside your own signed-in session. They go into the message and nowhere else.</p>
<h3>What is kept, and where</h3>
<p>Your addresses, names, colors, signatures, settings and Resend key are kept in Chrome's own storage for extensions, on your computer. The key is never given to Gmail's page. Removing the extension removes all of it.</p>
<h3>If you turn on Agents</h3>
<p>Agents are off unless you turn them on. Then the <code>ehlo</code> command on your own computer can hand drafts to the extension for you to approve. The two talk to each other on your computer, and nothing about it reaches the people who make ehlo. The command is told the addresses you chose for it, how much of your daily limit is left, and what became of its own batches. It is never given your key, your signatures, or anything from Gmail.</p>
<p>The drafts are files in a folder on your computer, until you delete them. The extension keeps the text of a batch until it is over, or for seven days if you do not answer. After that it keeps who the last 50 batches went to, the subjects and the outcomes. The messages you approve go to Resend, like any other you send.</p>
<h3>What ehlo does not do</h3>
<p>It has no accounts and no sign-in with Google. It counts nothing and reports nothing. It shows no advertising, and no data is sold or shared, because none is collected.</p>
<h2 id="website">This website</h2>
<p>This site sets no cookies and stores nothing on your device.</p>
<p>When you press Check domain on this site, your browser asks Google's public DNS service (<code>dns.google</code>) for that domain's mail records. The request carries the domain's name and nothing else, and is made only when you press the button. A domain you type into "Make it yours" stays in the page: it is not stored, not put in the address, and not counted.</p>
${countsVisits(site) ? counted(site) : UNCOUNTED}
<p>The pages are served by GitHub Pages, which, like any web host, sees the requests made to it. <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">GitHub's privacy statement</a> covers that.</p>
<h2 id="questions">Questions</h2>
<p>Open an issue <a href="${repo}/issues">on GitHub</a>.</p>
</article>
</section>`,
  };
}
