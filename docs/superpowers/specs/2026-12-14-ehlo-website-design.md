# ehlo website: design

Date: 2026-12-14. Approved in conversation by the owner: direction A ("The window"), all eleven
motion ideas, Umami for counting visits, three date states, and "Install from GitHub" until a
Chrome Web Store listing exists.

## 1. Purpose

A public home for ehlo at `https://ehlo.orchurate.com`, in the same repository as the
extension and served by GitHub Pages.

Who it is for, in order:

1. Someone whose own address is about to stop, or has just stopped, sending from Gmail, and
   who searched for why.
2. Someone deciding whether to trust an extension that touches their mail.
3. Someone who has installed ehlo and needs the guide.

It has done its job when a visitor understands in one screen what ehlo does, can try it
without installing anything, can check their own domain, can see exactly what leaves their
browser, and can get to the install and the guide in one click.

Not in scope: a blog, accounts, forms, translations, the Chrome Web Store submission itself.

## 2. Principles

- **The site runs the extension's real code** wherever it shows the extension: the From list,
  the countdown, the signature swap, the domain check, the permission list. What the visitor
  tries is what they get, and the two cannot drift apart.
- **It practices what the extension claims.** No cookies, nothing stored on the visitor's
  device, and a short, enforced list of what the page talks to (section 9).
- **One look.** Paper, ink and the orange dot, from `src/ui/ehlo.css`. System fonts, with the
  monospaced lowercase `ehlo` wordmark. Light and dark follow the system.
- **Motion with one idea behind it:** the orange dot carries a message down the page. Every
  effect is vector and CSS with small scripts and no animation library, and every one stands
  still when the system asks for reduced motion.
- **American English**, as everywhere in the project.
- **No personal details.** Examples use `you@yourdomain.com`, `you@gmail.com`, Ada Lovelace.

## 3. How it is built

- Source lives in `site/`. `npm run site` builds it into `dist-site/` with a script in
  `scripts/`, using the esbuild setup the extension already has. `npm run site:serve` serves
  `dist-site/` locally for a look.
- One new dev-only dependency, `marked`, to turn the guide's markdown into pages. No runtime
  dependency is added to the site or to the extension.
- Site scripts import from `src/` directly: `src/send/from-entries.ts`, `src/send/countdown.ts`,
  `src/gmail/from-menu.ts`, `src/gmail/compose-ui.ts`, `src/gmail/sending-chip.ts`,
  `src/gmail/signature-block.ts`, `src/signature/clean-signature.ts`, `src/domain/*`,
  `src/providers/resend-dns.ts`, `src/status/health.ts`, `src/ui/dom.ts`. Their styles come
  from `src/gmail/content.css` and `src/ui/ehlo.css`. Where a piece turns out to depend on
  Gmail's own page, the site wraps it; it does not fork it.
- Pure logic of the site (date states, the domain box, the demo's steps, the markdown
  rendering) is in small modules with unit tests, like the rest of the project.

## 4. Pages

| Path | What it is |
| --- | --- |
| `/` | Home (section 5) |
| `/guide/` | `docs/setup.md`, rendered |
| `/guide/cloudflare/` | `docs/dns-cloudflare.md`, rendered |
| `/privacy/` | What leaves your browser, for the extension and for this site. This is the privacy policy URL the Chrome Web Store asks for |
| `/404.html` | A short "nothing here" page with the way home |

The markdown files in `docs/` stay the one source of the guide. Rendering keeps GitHub's
heading anchors (for example `#1-verify-your-domain-in-resend`), because the extension links
to them, and rewrites links between the two documents to the site's paths.

Every page has the same header (logo, wordmark, How it works, Check your domain, Guide,
GitHub, install button) and footer (GitHub, Guide, Privacy, the license, and the line about
counting visits from section 9). Each has a title, a description, a share image and the
favicon, both made from the existing logo.

The site also has a `sitemap.xml` and a `robots.txt`, and each guide page has an "On this page"
list of its sections.

## 5. The home page

Top to bottom:

1. **Hero.** Headline, one paragraph, the install button and "Read the source", the "Make it
   yours" domain box, the date line, and the live compose demo (section 6).
2. **What is changing.** Three short paragraphs: what "Send mail as" is, what Gmail removes
   and for whom, and what ehlo does instead. Written for someone who arrived from a search.
3. **How it works.** Three steps: verify your domain in Resend, make a key that can only
   send, pick your address in From. Each links into the guide.
4. **Check your domain.** The real check (section 7).
5. **What you get.** Signatures per address; a copy of everything you send, filed under "Sent
   with ehlo"; a few seconds to cancel; a color per address; several Gmail accounts.
6. **What leaves your browser.** The diagram and the permission list (section 8).
7. **Open source.** The repository, the license, and how to check a published zip against
   the source.
8. **The arrival.** The message from the hero lands in an inbox, and the install button.

### 5.1 Date states

Google has said "January 2027" and no day. The page therefore has three states, chosen from
the visitor's clock:

| | Before January 2027 | During January 2027 | From February 2027 |
| --- | --- | --- | --- |
| Headline | Gmail is dropping ~~Send mail as~~. Keep your address. | Gmail is dropping ~~Send mail as~~ this month. Keep your address. | Gmail dropped ~~Send mail as~~. Get your address back. |
| Date line | N days until January 2027 | Happening this month | Gone since January 2027. Back in about fifteen minutes. |
| Section 2 heading | What is changing in January 2027 | What is changing this month | What changed in January 2027 |
| Section 2 opening | what will stop | what is stopping | "Did your address stop sending from Gmail? Here is why, and the fix." |

The two boundaries are constants in one module; the second is the extension's own
`SEND_AS_CUTOFF`. All three texts are in the page and a script shows one. Without scripts the
page shows the state that was current when it was built, and a scheduled run of the deploy
workflow on the first of January and of February keeps that right.

The number of days in the date line is written by the page's script, because a number baked in
when the site is built would be wrong the next day. Without scripts the line reads "Starting
in January 2027".

"The visitor's clock" means the visitor's own calendar: January begins at midnight where the
visitor is. The page as built, which is what a visitor without scripts reads, uses the
Greenwich calendar.

### 5.2 The install button

One constant holds the Chrome Web Store address. While it is empty the button reads "Install
from GitHub" and opens the install section of the guide. Once it is set the button reads "Add
to Chrome" and opens the store.

## 6. The demo

A mock compose window holding real parts.

- **Real:** the From list (`createFromMenu`), its entries (`buildFromEntries`), the "as
  address" chip, the countdown overlay and its timing, the signature block and its swap, the
  "Sent as" notice.
- **Mock:** the window around them, the To and Subject rows, the Send button, and the fact
  that nothing is sent. A line under the window says so: "A demo. Nothing is sent."

What it holds: a Gmail address, two ehlo addresses on the visitor's domain (section 6.1), a
different signature for each, and a few words of message.

What the visitor can do: open From and choose any entry; watch the signature change; press
Send; cancel during the countdown with the button or Escape; let it finish and see the
notice, then the envelope (section 10, effect 3). "Send again" resets it.

Until the visitor first touches it, the demo plays itself through those steps in a loop. A
pause control is always visible while it plays, and it also stops for good on the first
click, key press or focus inside the window.

The window is light in both themes, as Gmail's is, because the extension's own styles are
written for Gmail's page. The message in it cannot be edited. While the demo plays itself it
never opens the From list, never takes the keyboard's focus and never moves the page, and it
starts over when its window is scrolled out of view. On this site the "Sent as" notice sits at
the lower right, because Gmail's place for it, the lower left, is where the install button is.

### 6.1 Make it yours

A box in the hero takes a domain. While it holds a valid one, every example address on the
home page uses it: the demo's entries and signatures, the checker's field, the diagram, the
arrival. It is kept in the page's memory only. It is not stored, not put in the address bar,
and never sent to Umami. An empty or invalid box means `yourdomain.com`.

## 7. Check your domain

The extension's own check: `checkDomain` with Resend's rules and the DMARC rule, through the
same lookup. It starts with the domain from "Make it yours". It shows the three lines with
their chips, the name each record was looked for at, and the advice for a gap, with the same
words the options page uses. A line beside the button says what happens: the lookups go from
this browser to Google's public DNS service, carry the domain name and nothing else, and are
made only when the button is pressed.

## 8. What leaves your browser

- **The diagram.** One line from "your browser" to "Resend", labeled with what travels on it
  (the message, with your key). A second, dashed one to Google's DNS service, labeled "only
  when you press Check domain". Nothing else is drawn, and a caption says that nothing else
  exists: no ehlo server, no analytics in the extension.
- **The permission list.** Read from `manifest.json` when the site is built, each with one
  sentence in plain words. The build fails if the manifest holds a permission or a host the
  site has no sentence for, so the list cannot fall behind.

## 9. What the site itself talks to

- **Itself**, for its pages, scripts, styles and images.
- **Google's public DNS service**, only when a visitor presses Check domain.
- **Umami**, to count visits. The script address and the website ID are two constants. While
  either is empty the site ships without the script. It is loaded with Do Not Track respected
  and limited to the real domain, so previews count nothing. Four events are recorded, by
  name only and with nothing attached: install pressed, demo used, domain checked, guide
  opened.

Every page carries a Content Security Policy that allows exactly these and nothing more. The
footer says: "No cookies. Visits are counted with Umami, which stores nothing on your
device." The privacy page says the same at length, and says that the extension counts
nothing.

The first plan's policy allows the site itself and Umami only. Google's DNS service is added to
the policy, and to the privacy page's part about this website, by the second plan, together
with the checker that uses it. The Umami tag carries no integrity hash: the script changes
whenever Umami is updated, and a hash would then silently stop the counting. The policy limits
what that script can reach to its own origin.

The events are sent by the page's own script, not by Umami's `data-umami-event` attribute. For
a link, that attribute holds the visitor on the page until the counter has answered, so a slow
counter would make the install button look dead.

## 10. Motion

| # | Effect | What happens | Reduced motion |
| --- | --- | --- | --- |
| 1 | The dot comes alive | On load the dot leaves the logo, draws the ink line through "Send mail as", and comes to rest by the compose window | The line is already drawn, the dot already there |
| 2 | The demo plays itself | Section 6 | It does not play; it waits to be used |
| 3 | Send folds into an envelope | When a send completes, the window folds shut with the dot as its seal and moves down a thin ink line as the page scrolls | The envelope is shown at rest beside each section |
| 4 | The domain ripples | Typing a domain flips every address on the page letter by letter, like a departures board | The addresses change at once |
| 5 | Postmarks | As the envelope passes a section, the section is stamped with a postal cancel mark | The marks are there from the start |
| 6 | The checker scans | The dot runs along the three records and each chip lands like a stamp | The chips appear |
| 7 | The diagram draws itself | The lines draw when the section comes into view, and dots travel along them | The lines are drawn, nothing travels |
| 8 | The arrival | The envelope opens in an inbox showing the hero's message from the visitor's domain, and the dot settles into the install button | The opened message is shown |
| 9 | A small secret | Typing `ehlo` anywhere outside a field makes a corner of the page answer `250 pleased to meet you` | The same, without movement |
| 10 | Paper | A faint grain, ink that settles into headings as they appear, and a dark theme that reads as a desk at night | The grain and the theme stay; headings do not animate |
| 11 | Page turns | Going between home, the guide and privacy slides like a sheet of paper, where the browser supports it | A plain page load |

Rules for all of them: only `transform` and `opacity` are animated; nothing animates while it
is off screen; no effect moves the page's layout; decoration is hidden from screen readers.

The envelope sets off when a send completes, and also when the visitor scrolls past the hero
before any send has completed, so that the postmarks and the arrival are seen either way. The
line it travels on is drawn only where there is a margin beside the text, from 1180 pixels of
width. The paper grain is a file, `/grain.svg`, because the policy does not allow a picture
written into the stylesheet. Where a browser cannot say what is on screen, everything an
effect would reveal is shown at once, and a printed page shows everything as well.

Two cells of the table above were built differently. The dot of effect 1 is taken away once it
has drawn the line, instead of resting by the compose window. With reduced motion no envelope
is drawn beside the sections: the postmarks, which are there from the start, say the same.

## 11. Accessibility and speed

- Everything the demo and the checker can do can be done with the keyboard, with visible
  focus, and results are announced.
- Text contrast meets WCAG AA in both themes.
- The home page transfers at most 250 KB, not counting Umami, and has no layout shift.
- The site is usable with scripts off: all text, the guide, the privacy page and the links
  work; the demo and the checker say they need scripts.

## 12. Hosting

- A GitHub Actions workflow runs `npm run check`, builds the site, and deploys it to GitHub
  Pages on every push to `main`, on the two scheduled dates of section 5.1, and by hand.
- `dist-site/` holds a `CNAME` file with `ehlo.orchurate.com`. The DNS record is a CNAME from
  `ehlo.orchurate.com` to `momentmaker.github.io`. HTTPS is enforced once GitHub has issued
  the certificate.

GitHub ignores the `CNAME` file for a site deployed by a workflow. The domain is set in the
repository's Pages settings.

## 13. Changes to the extension

The Guide button and the links in "Getting started" point at `https://ehlo.orchurate.com/guide/`
and its pages instead of the files on GitHub. `README.md` and `docs/release.md` name the site.
Nothing else in the extension changes, and it gains no permission.

## 14. Testing

- Unit tests: the date states at their boundaries; the domain box (valid, invalid, empty);
  the demo's steps, including cancel and "send again"; the markdown rendering (anchors kept,
  links rewritten, hostile HTML in a document not passed through); the permission sentences
  against the manifest.
- A test over the built site: every internal link resolves; every page has a title,
  description and the policy of section 9; no page references anything outside the three
  parties of section 9.
- Headless screenshots of the home page in light, dark and reduced motion, at a phone width
  and a desktop width, looked at before each hand-over.
- A Lighthouse run before the first hand-over.
- Live checks by the owner: the page on the real domain, on a phone and a desktop.

## 15. Order of work

Two plans.

1. **The site, standing still.** The build, every page, the guide and privacy pages, the
   header and footer, the home page with all its sections and its three date states as
   plain content, the permission list, the policy, Umami, the workflow, the domain, and the
   extension's links. After this plan the site is live and useful.
2. **The site, alive.** The demo, "Make it yours", the checker, the diagram's drawing, and
   the eleven effects.

The first plan goes first because January is close and a plain, correct site is worth having
on its own.

## 16. Still needed from the owner

- The Chrome Web Store address, when the listing exists. It goes in `storeUrl` in
  `site/config.ts`.
- A release on GitHub with the zip attached, so that "Install from GitHub" leads somewhere
  (`docs/release.md`, steps 4 to 6).

Given on 2026-12-14: the Umami script address and website ID, and the yes for the DNS record.

## 17. Instructions for AI assistants

Asked for by the owner on 2026-12-14. Many people will ask an AI assistant to help them
instead of reading the guide. The site serves `/llms.txt`, written for that reader, and
`/llms-full.txt`, the same followed by both guide documents. The instructions say to go one
step at a time, to begin by asking for the address, the DNS provider and whether mail already
arrives, never to ask for the Resend key, and not to make up DNS values. Every page's head
points at the file, and the home page shows a prompt to give an assistant, with the visitor's
domain in it and a copy button.
