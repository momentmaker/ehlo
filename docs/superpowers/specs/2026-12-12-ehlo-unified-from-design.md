# ehlo — one From control, connections, and a designed setup

Date: 2026-12-12
Status: draft for review
Builds on: `2026-12-11-ehlo-design.md` (the "base spec"). Everything there stands unless this
document changes it.

## 1. Why

The first run of ehlo in real Gmail showed two rows labeled From: Gmail's own "Send mail as"
row, and ehlo's row under it. Until January 2027 every person who needs ehlo is in that state,
because the feature ehlo replaces still exists. After January most of them will have only
ehlo's row. The transition is the product's first impression, and two From rows fail it.

What the owner asked for:

- one dropdown that holds both kinds of address, with a clear sign of which is which;
- a designed look for everything ehlo shows, including the options page;
- more than one Resend key, each tied to an address;
- five additions: import of existing Gmail aliases, an always-visible "sending as" cue, a
  ready-made Gmail filter, a domain health check, and per-address signatures.

Decisions already made in conversation: an address that exists in both Gmail and ehlo is shown
once and sent by ehlo; the cue is a chip in the Send row; the options page is one page of
address cards; the domain check may use Google's public DNS service.

Success looks like this: a person who has "Send mail as" today installs ehlo, sees one From
control they understand at a glance, moves an address over in under a minute, and can tell at
any moment while writing which address the message will leave from.

## 2. Scope

### First build

- The unified From control, replacing Gmail's own From row wherever ehlo is attached.
- Connections: several provider keys, each address tied to one.
- The "sending as" chip.
- Alias import: ehlo learns the aliases Gmail lists and offers to set them up.

### Second build

Built as three plans (section 9).

- ehlo's own look: a logo, and one visual language for everything where ehlo itself is
  speaking (3.14, 3.16).
- The options page redesigned as address cards (3.10).
- The toolbar icon: a status panel and a badge (3.15).
- The blind copy sent to the Gmail account's `+ehlo` address, the Gmail filter file that files
  those copies away, and a "Sent with ehlo" place in Gmail (3.12, 3.17).
- Per-address signatures (3.7).
- The domain health check (3.11).
- A getting-started walkthrough on the first-run card, and guides for any DNS provider and for
  Cloudflare (3.18).

All text ehlo shows, and all its documentation, uses American spelling.

### Not in this round

Providers other than Resend (the connection model makes room for them, nothing more),
replacing Gmail's Send button, schedule send through Resend, a full dark-theme pass for what
ehlo draws inside Gmail, and everything the base spec lists under "Later" that is not named
above.

## 3. Behavior

### 3.1 When ehlo's From control appears

In every compose window ehlo is attached to, for a Gmail account with at least one ehlo
address. In that window Gmail's own From row is hidden. An account with no ehlo address sees
plain Gmail: ehlo adds no control and hides nothing there.

Gmail's row is hidden by a class that ehlo puts on the compose window it owns. A window ehlo is
not attached to keeps Gmail's row without ehlo doing anything.

### 3.2 What it lists

A closed control shows the selected entry as `Name <address>` with a color dot. Opened, it
lists, in this order:

1. The Gmail account's own address.
2. Each ehlo address for this account, in the order of the options page.
3. Each alias Gmail offers that is not an ehlo address.

An address present both as a Gmail alias and as an ehlo address appears once, as the ehlo
entry. Addresses are compared without regard to case.

Every entry carries a marker of how it is sent:

| Entry | Dot | Marker |
| --- | --- | --- |
| Gmail's own address, and aliases on `gmail.com` or `googlemail.com` | gray | `Gmail` |
| ehlo address | the address's color | `ehlo · Resend` (the provider's name) |
| Any other Gmail alias, before 1 February 2027 | gray | `Gmail · may end Jan 2027`, and a "Set up" link |
| Any other Gmail alias, from 1 February 2027 | gray | `Gmail` |

Google removes "Send mail as" only for addresses it does not host, and ehlo cannot tell from
Gmail's menu whether an alias on another domain is hosted by Google. That is why the marker
says "may end". An alias still listed after the removal is one Google hosts, so the note and
the link are dropped then.

The control is ehlo's own component, not a browser `select`: a button that opens a list, usable
with the mouse and with the keyboard (arrows, Enter, Escape), with the roles a screen reader
expects. Inside Gmail it follows Gmail's look.

### 3.3 Choosing an entry

- A Gmail entry: ehlo sets Gmail's own From to that address, and Gmail sends. ehlo does
  nothing at Send, apart from the wrong-From question of the base spec.
- An ehlo entry: ehlo sends as in the base spec. Gmail's own From is set to the same address
  when Gmail still offers it as an alias, and to the account's own address otherwise. During
  the transition that keeps the signature Gmail has for the alias, and it means the fallback
  does not expose the Gmail address. The fallback button names what it will do: "Send through
  Gmail as `<address>` instead", where the address is whatever Gmail's From is at that moment.
- "Set up" on an alias: opens ehlo's options with the address, the name and the Gmail account
  filled in. The selection does not change.

The choice is remembered per draft, as in the base spec.

If Gmail refuses to set its From (the alias has gone), ehlo keeps the previous selection and
shows a notice in the compose window.

### 3.4 Starting selection

The first that applies:

1. The entry remembered for this draft, if it is still offered.
2. On a reply or forward, an ehlo address that the original message was sent to.
3. Whatever Gmail itself has selected, when that is not the account's own address. If that
   address is also an ehlo address, the ehlo entry.
4. The ehlo address marked default.
5. The Gmail account's own address.

Rule 3 gives a correct answer at once for replies during the transition, because Gmail already
picks the alias a conversation was addressed to. The base spec's rule still holds: on a reply
where ehlo does not yet know the original recipients and the user has not chosen, the first
Send asks the user to check From.

While a Gmail entry is selected, a change Gmail makes to its own From is followed. While an
ehlo entry is selected, it is ignored.

### 3.5 The "sending as" chip

While an ehlo entry is selected, a chip sits in the free space at the right of the Send row:

> ● as you@yourdomain.com

The dot and the chip's tint are in the address's color. Hovering it shows the full name and
the provider. A long address is cut short with an ellipsis. With a Gmail entry selected there
is no chip, and the window looks like plain Gmail. Gmail's Send button is not changed.

The chip takes no space. It floats over the Send row, level with the Send button, and clicks
pass through it. A compose window has a fixed height, so anything that takes a line of space
pushes the Send row out of the window: the probe showed exactly that with a strip above the
Send row, which is what was first chosen.

### 3.6 Colors

Each ehlo address has a color from a fixed palette of eight. A new address gets the first
color no other address of that account uses. The color can be changed in the options.

### 3.7 Signatures

Each ehlo address may have a signature. An address without one leaves whatever signature
Gmail put in the message.

- Selecting an ehlo address that has a signature replaces the content of the message's
  signature block with it. If the message has no signature block, one is added at the end of
  the user's text, before any quoted text.
- Selecting a Gmail entry, or an ehlo address without a signature, puts back the signature the
  message had before ehlo first changed it. A block ehlo added is removed. Gmail may then
  change the signature again by its own rules.
- ehlo never overwrites a signature block the user has edited. It replaces a block only when
  it recognizes what is in it:
  - the signature Gmail put in a window nobody had written in yet;
  - a signature ehlo has seen Gmail use for this account;
  - what the block holds right after ehlo changed Gmail's From, when that differs from what it
    held just before, because Gmail swaps signatures by itself in accounts that have one per
    address;
  - one of the account's ehlo signatures;
  - nothing at all.

  Text and picture addresses are compared, not markup, so Gmail tidying the HTML does not
  count as an edit, and neither does the user changing only the formatting. The block is read
  as it is on the page, so anything the user added to it counts, including what a signature
  may not hold, such as a picture pasted from the computer. Anything else is the user's own
  and is left alone.
- A Gmail signature that says the same as one of ehlo's is Gmail's as well, as it is for
  anyone who gave ehlo the signature they use in Gmail. It is never removed.
- When ehlo has no record of the signature a window started with, as with a draft reopened
  later, selecting a Gmail entry removes ehlo's signature and leaves the block empty.
- Only the signature block in the user's own text is touched, never one inside quoted text.
- For an ehlo address, Gmail's From is changed before the signature, and the signature is set
  again when Gmail reports that its From changed, so that a signature Gmail swaps in is seen
  and replaced. For a Gmail entry the order is the other way round: the message's own
  signature is put back first, so that Gmail's rule for swapping signatures finds one it
  knows. What ehlo itself writes is never taken for Gmail's doing.

A signature is HTML. It is cleaned when it is pasted, when it is saved and again when it is
inserted, because it is written into ehlo's own page and into Gmail's: only plain formatting,
links to `http`, `https` and `mailto`, images from `https`, and tables survive. No scripts, no
event attributes, no styles that load anything or move content out of its place: sizes are
bounded, and negative ones and `!important` are refused. A signature may be at most 20,000
characters of HTML. A paste that is too large, a file, or a picture that cannot be kept is
left out, and the form says so.

To make moving easy, ehlo notes the signature Gmail puts in a compose window, together with
the address Gmail had selected there: in a fresh window, and when Gmail swaps it after a
change of From. A signature that cleaning would change is not noted. The address form offers "Use the signature Gmail has for this address" when it
has one. ehlo does this only for Gmail accounts that have an ehlo address.

### 3.8 Learning Gmail's aliases, and the nudge

Each time a compose window opens, the content script tells the service worker which aliases
Gmail lists for that account (address and name). The service worker stores the latest list per
account.

If an account has aliases on a domain other than `gmail.com` or `googlemail.com` that are not
ehlo addresses, and the date is before 1 February 2027, Gmail shows one notice naming all of
them, at the lower left where it cannot cover a Send button:

> Gmail may stop sending as you@yourdomain.com in January 2027. Set it up in ehlo to keep using it.
> [Set up] [Don't show again] [×]

"Set up" opens the options and puts the notice away until Gmail is reloaded. Closing the
notice with × does the same without opening anything. "Don't show again" is remembered per
account and address, for good. The notice is drawn as section 3.16 describes.

### 3.9 Connections

A connection is a provider, a label and a key. Each ehlo address uses exactly one connection.
Several addresses can share one.

- Adding an address offers the existing connections and "a new key".
- A connection's key is shown only as its last four characters.
- A connection that an address still uses cannot be removed. That is checked against what is
  stored at the moment of removal, not what the page showed when it was drawn.
- A connection's key can be replaced, and an address can be switched to another connection,
  without removing and re-adding anything.
- An install that has the single key of the base spec is converted once: one connection is
  created from that key, labeled `Resend`, and every address is pointed at it.

Keys stay in the service worker and ehlo's own pages (the options page and the toolbar panel,
which reads stored data to tell whether an address has a key), as in the base spec. What the content
script receives about a connection is its provider's name and whether a key is present.

### 3.10 The options page (second build)

One page, in ehlo's look (3.14), following the system's light or dark theme.

- **Header:** the logo and `ehlo` wordmark, a Guide button that opens the setup guide, and a
  Settings button for the undo delay and the blind copy.
- **Addresses**, grouped by Gmail account. Beside each account's heading: the address its
  copies arrive at, and "Gmail filter" (3.12). Each address is a card:
  - color dot, name, address, and "default" when it is;
  - health at a glance: the result of the last test message, and of the last domain check. A
    test result is forgotten when the address or its key changes, because it no longer says
    anything;
  - its actions: Send test, Signature, Check domain, Edit, Remove. Check domain opens a panel
    inside the card. Signature opens the address form with the signature field focused, and
    reads "Add signature" until the address has one.
- **Found in Gmail:** each alias from 3.8 that is not set up, as a row with a "Set up" button.
- **Add address.**
- **Connections:** label, provider, masked key, how many addresses use it, Replace key, Remove.

First run shows a single card, "Add your first address", holding the address fields and the
key field together, with the found-in-Gmail rows above it when there are any.

Adding or editing an address asks for: the Gmail account (offered from the accounts ehlo has
seen), the address, the name, an optional reply-to, the color, the connection, an optional signature, and
whether it is the default. The connection choice offers the existing connections and "A new Resend key",
which shows a key field in the same form. While the form is filled in, a line shows what
recipients will see: the name and address, and the signature when the address has one.
The signature is edited in the form and not on the card, because the cards are redrawn
whenever a test or a domain check finishes and the form is not. It is shown, and its preview
with it, on white in both themes: a signature brings colors chosen for a white page.

The Guide button opens `https://github.com/momentmaker/ehlo/blob/main/docs/setup.md`. That
address is one constant, to be changed if the repository is published elsewhere.

### 3.11 Domain check (second build)

"Check domain" on an address card looks up the DNS records that decide whether mail from that
domain is trusted, and shows each as found, missing, or unclear:

| Check | What is looked up |
| --- | --- |
| DKIM | The provider's signing record for the domain. For Resend, a TXT record at `resend._domainkey.<domain>` holding a key. A record of another kind at that name, such as a DMARC record a wildcard put there, does not count |
| DMARC | A TXT record at `_dmarc.<domain>` starting `v=DMARC1` |
| SPF and return path | The provider's record for its bounce address. For Resend, a TXT record at `send.<domain>` or `rsend.<domain>` starting `v=spf1`. Advisory: shown as unclear, not missing, when absent, because Resend lets the `send` name be changed |

Resend's documentation, read on 2026-12-13, gives the signing record as a TXT at
`resend._domainkey` and the bounce records as an MX and a TXT at `send`. DMARC is looked for
at `_dmarc.<domain>` and then at each parent domain, because a subdomain without a record of
its own inherits its parent's.

Three rules keep the check from saying more than it knows:

- **No answer is not an answer.** When the DNS service answers but has nothing usable for a
  name, that line is unclear and says so, without telling the user to add a record. A domain
  is not shown as fine while DKIM or DMARC is unclear. A check in which no name was answered
  is treated as one that could not run: nothing is stored.
- **Found at a parent is said so.** ehlo has no list of public suffixes, so it cannot tell
  `example.com` from `uk.com`. A DMARC record found at a parent is reported as found, with a
  line naming the parent and asking the user to add their own if that parent is not theirs.
- **Never from the cache.** The request tells the browser not to reuse an earlier answer, so a
  record added a moment ago is seen.

A check is forgotten when its address changes, and dropped when the address changed or was
removed while it ran. Replacing a key forgets the test result but keeps the check, because a
key says nothing about DNS.

A looked-up name may be an alias: Resend's newer setup makes `send.<domain>` an alias for a
name of Resend's own (seen on the owner's domain on 2026-12-14). The DNS service follows
aliases, and the check reads the TXT records at the end of the chain.

The lookups go to Google's public DNS service, `https://dns.google/resolve`, from the options
page, and only when the button is pressed. That service learns the domain name. The result and
its time are stored with the address so the card can show them.

When the page opens, a stored result with a gap or an unclear line is shown on its card, so
the advice is there without asking DNS again. A healthy result stays behind its chip until
the domain is checked again. A stored result of a shape this version does not know is read as
no check, so data left by another version cannot break the page or the toolbar panel.

The result panel is named "Domain check for <address>" for screen readers, and every link that
opens a new tab says so in its accessible name.

### 3.12 Where the copy goes, and the Gmail filter file (second build)

The blind copy of each message ehlo sends goes to the Gmail account's plus-address,
`<name>+ehlo@<domain>`, not to the plain address. Gmail delivers it to the same mailbox, and
the address it was delivered to tells the copies apart from all other mail. No copy is added
when the Gmail address, plain or plus, is already a recipient. This replaces the base spec's
rule that the copy goes to the plain address.

"Gmail filter", beside each Gmail account's heading, downloads a file in the format Gmail
imports under Settings → Filters and Blocked Addresses → Import filters. It holds one filter:
mail delivered to the plus-address skips the inbox, is marked read, is never sent to spam, is
never marked important, and gets the label `Sent with ehlo`. One filter covers every ehlo
address of the account, including addresses added later. A line beside the button says where
to import it.

The file is an Atom feed with one `entry` of `apps:property` elements, which is what Gmail's
own export writes. Google does not document the format. The match is the property
`hasTheWord` with the value `deliveredto:<plus-address>`.

### 3.13 When things go wrong

| Situation | Behavior |
| --- | --- |
| Gmail's From row cannot be found to hide | It stays visible. The user sees two rows, as before this change. ehlo's control still works |
| Gmail's alias list cannot be read | ehlo's control lists the Gmail address and the ehlo addresses only |
| Gmail refuses a From change | Previous selection kept, notice shown (3.3) |
| Gmail's Send button cannot be found to place the chip by | No chip. Sending is unaffected |
| Gmail's recipient table cannot be found to place ehlo's From row in | ehlo falls back to InboxSDK's row helper, which works but sits a little low and keeps the recipients open |
| An address's connection has no key, or the connection is gone | Send is refused with "This address or its key is no longer set up in ehlo's options." |
| The signature block cannot be found or changed | The signature is left as it is. Sending is unaffected |
| The DNS service does not answer | The check shows "could not check", and nothing stored changes |
| Gmail is about to send, and its own From is not the address the control shows | The send is stopped, the control is changed to what Gmail is set to, and a message names both addresses. This is checked at every Send that Gmail would carry out, so it does not depend on ehlo having tracked every change |
| The selected ehlo address was removed in the options while its window was open | Nothing is sent. The control and the chip change to what Gmail will use, and a message says the address is no longer set up |
| A tab was open when ehlo was updated or reloaded, so it can no longer reach ehlo | The compose window says so and asks for a reload, instead of "could not load its settings". The page notice has a "Reload tab" button, the toolbar badge shows on that tab, and the panel offers the same button |
| The "Sent with ehlo" item cannot be added to Gmail's sidebar | It is left out. "View copy" on the sent notice and the link in the panel still work |
| A Gmail tab does not answer the panel or the badge check | It is treated as a tab that needs reloading |
| ehlo's From control cannot be placed in the window at all | ehlo stands down for that window: Gmail's own From row is left visible, a message says the window sends through Gmail, and ehlo intercepts nothing there |

Every fail-closed rule of the base spec is unchanged.

### 3.14 ehlo's look (second build)

Paper and ink: a warm paper background, near-black ink for text and primary buttons, hairline
borders, muted secondary text, and the lowercase `ehlo` wordmark in a monospace face, a nod to
the mail-server greeting it is named after. Green, amber and red appear only as small dots and
chips that carry a status. One orange, `#ff5a36`, belongs to the logo alone.

**The logo** is a lowercase "e" in paper on a rounded ink square, its tail ending in an orange
dot. The dot echoes the colored dot every address has. The drawing is kept in the repository
as one SVG file, and the four sizes Chrome asks for (16, 32, 48 and 128 pixels) are generated
from it and committed.

**Where the look applies.** Everything where ehlo itself is speaking: the options page, the
toolbar panel, notices on the Gmail page, and the two things ehlo shows inside a compose
window (its message line and the countdown). The From row, its dropdown and the "as …" chip
keep following Gmail, because they sit among Gmail's own controls.

**Light and dark.** The options page and the toolbar panel follow the system theme: in dark,
paper and ink swap places. What ehlo shows inside Gmail is paper in both of Gmail's themes, so
that it is never mistaken for one of Gmail's own messages.

**An address's color** runs through everything that concerns that address: the From list, the
chip, the countdown, the "Sent as …" notice, its card and its row in the panel.

**Motion** is small: notices slide in, the chip fades when From changes, the countdown line
drains. None of it runs for a user whose system asks for reduced motion.

The mockups approved in conversation on 2026-12-13 are kept in `.superpowers/brainstorm/` as
`design-sheet.html`.

### 3.15 The toolbar icon (second build)

Clicking the icon opens a small panel.

- **Header:** logo, wordmark, and a button that opens the options page.
- **A reload strip**, only when the tab in front is a Gmail tab that cannot reach ehlo: "This
  Gmail tab cannot reach ehlo." with a "Reload tab" button.
- **Addresses** of the Gmail account in the tab in front, or of every account when that tab is
  not Gmail. Each row: color dot, name, address, "default", and one health chip, the most
  serious of: no key, last test failed, a domain record missing, ready.
- **Aliases Gmail still sends**, as in 3.8, each with "Set up", which opens the options page
  with the address filled in.
- **"Sent with ehlo"** (3.17), when the tab in front is a Gmail tab that answers and the blind
  copy is on.
- **Footer:** "Open options" and "Guide".

Before any address exists the panel shows one button, "Set up your first address".

**The badge.** The icon carries a small amber badge on a Gmail tab when that tab cannot reach
ehlo, or when an address of that tab's account has no key or failed its last test. A missing
DNS record does not raise the badge, because that check is advisory. No badge means nothing
needs attention. The badge is worked out when ehlo starts, when a Gmail tab loads, and when
ehlo's stored settings change.

### 3.16 Notices and the countdown (second build)

**Notices on the Gmail page** are paper cards at the lower left: a small `ehlo` tag with a
status dot (red: needs you, amber: heads-up, green: done), the message with any address in
bold, and its actions on one line that never wraps, the first as an ink button and the rest as
quiet text buttons. A × closes the card.

- The "tab cannot reach ehlo" notice has a "Reload tab" button.
- The "Sent as …" notice shows the address's own color as its dot, and has "View copy" when
  the blind copy is on (3.17).

**Inside a compose window**, the message line is a paper strip with a red dot, and the
countdown is a paper veil over the window: the `ehlo` tag, "Sending as <address> in 4s" with
the address's color dot, a thin line in that color that drains as the seconds run out, and a
Cancel button. Escape cancels too, while the countdown or the preparation before it is
showing.

### 3.17 "Sent with ehlo" (second build)

Mail ehlo sends is not in Gmail's Sent folder. Three links open the copies instead, each by
searching Gmail for mail delivered to the account's plus-address (3.12), so they work whether
or not the filter file was imported:

- an item named "Sent with ehlo" in Gmail's left sidebar, under Sent;
- "View copy" on the "Sent as …" notice;
- "Sent with ehlo" in the toolbar panel.

All three appear only for an account that has an ehlo address and has the blind copy switched
on.

### 3.18 Getting started (second build)

The hardest part of setting up happens outside ehlo: verifying a domain in Resend by adding
DNS records. ehlo walks a new user through it, and the domain check (3.11) then shows whether
it worked.

**On the first-run card**, above the form, four numbered steps:

1. **Add your domain in Resend.** A link opens Resend's Domains page
   (`https://resend.com/domains`). One line says that Resend will list a few DNS records to add
   wherever the domain's DNS is managed, with two links into the guide: "Using Cloudflare" and
   "Any other provider".
2. **Create a key that can only send.** A link opens Resend's API Keys page
   (`https://resend.com/api-keys`). One line gives the two choices to make there: permission
   "Sending access", limited to that domain.
3. **Add your address.** The form itself.
4. **Send a test and check the domain.** Both are buttons on the card that appears.

When an address is added later and "A new Resend key" is chosen, a line under the key field
offers the first two steps in short form ("New domain? Add it in Resend first, then create a
key for it"), with the same links.

A newly added card points at its next step: "Send test" until a test was sent, then "Check
domain" until the domain was checked. The domain check is still never run without a press,
because it tells an outside service the domain name (section 5).

**The guides.** `docs/setup.md` stays the one page a new user follows, and works for any DNS
provider: what each record is for, in a sentence; where it goes; how to tell that it worked.
It gains:

- **"Receiving and sending, side by side".** Sending and receiving are separate. Whatever forwards
  mail for the domain to Gmail (ImprovMX, Cloudflare Email Routing, a registrar's forwarding)
  owns the MX and SPF records at the domain's root. Resend's records live under `send` and
  `resend._domainkey`, so the two do not collide, and one DMARC record at `_dmarc` covers both.
- **Links to Resend's own per-provider pages** (`https://resend.com/docs/guides/dns/…`) for
  providers the guide does not cover, instead of repeating them.

A companion, `docs/dns-cloudflare.md`, is a worked example for Cloudflare: Resend's "Sign in to
Cloudflare" button, which adds the records by itself; the manual way (three records, at `send`
and `resend._domainkey`, with names typed without the domain); that an alias record must be
set to "DNS only", or the domain never verifies; and how to add the DMARC record.

Checked against Resend's documentation on 2026-12-14: the automatic Cloudflare setup, the
manual record names, and that proxied alias records never verify.

## 4. Architecture

### 4.1 Data

```ts
interface Connection {
  id: string;
  provider: 'resend';
  label: string;
  apiKey: string;
}

interface Identity {
  id: string;
  gmailAccount: string;
  address: string;
  displayName: string;
  replyTo: string | null;
  isDefault: boolean;
  connectionId: string;
  color: string;                // one of the eight palette values
  signatureHtml?: string | null; // absent on addresses saved before signatures
}

interface GmailAlias {
  address: string;
  name: string;
}
```

Stored keys: `connections`, `identities`, `settings`, `sentDraftIds`, `fromByDraft`,
`gmailAliases` (per Gmail account), `dismissedNudges`, and in the second build
`gmailSignatures` (per Gmail account, then per address), `lastTests` and `domainChecks` (per
address). `resendApiKey` is removed by the one-time conversion.

### 4.2 Sending

The service worker resolves address → connection → provider → key. Providers are looked up by
name in one small registry, which also gives each provider's display name and, in the second
build, the DNS records it expects. `handleSend` answers `not_configured` when the address, its
connection or the key is missing. Nothing else on the send path changes.

### 4.3 Building the list

One pure function produces the entries of 3.2 from the Gmail account, its ehlo addresses, the
aliases Gmail lists, and today's date. Another picks the starting selection of 3.4. Both live
in `src/send/` and are tested without a page.

```ts
interface FromEntry {
  address: string;
  label: string;                 // Name <address>
  route: 'gmail' | 'ehlo';
  color: string | null;          // null for Gmail routes
  marker: string;                // "Gmail", "ehlo · Resend", "Gmail · may end Jan 2027"
  offersSetup: boolean;
}
```

### 4.4 The compose handle

`ComposeHandle` gains what the flow needs and nothing about how Gmail does it:

```ts
gmailFromChoices(): GmailAlias[];
gmailFrom(): string;
setGmailFrom(address: string): boolean;           // false when Gmail refuses
onGmailFromChanged(handler: (address: string) => void): void;
showSendingAs(cue: { label: string; via: string; color: string } | null): void;
knowSignatures(known: { ehlo: string[]; gmail: string[] }): void;
setSignature(html: string | null): void;          // null puts back what was there
```

`showFromControl` takes `FromEntry[]`. The From control becomes its own component in
`src/gmail/`, with the list drawn outside the recipient row so it is not clipped.

ehlo's From row is a row of Gmail's own recipient table, built to the shape of Gmail's From
row as the probe recorded it: `tr.bzf` holding `td.ok.az4 > label.gO.zl` and `td.az3`. It is
placed where Gmail's From row is, or first in the table when Gmail has none. It replaces
InboxSDK's `addRecipientRow`, whose stylesheet zeroes the label's padding, which is why the
row sat low, and forces the address area to stay open, which is why a stray "Recipients" line
appeared. Gmail's own From row is the `.GS tr` that holds a `[role="button"][aria-haspopup]`
and no recipient input.

The chip is positioned from the rectangle of Gmail's Send button, found with the selector
InboxSDK itself uses, and repositioned when the window resizes.

`src/gmail/` uses InboxSDK's `getFromContactChoices`, `getFromContact`, `setFromEmail` and
the `fromContactChanged` event. Reading InboxSDK 2.2.37 shows that `setFromEmail` clicks the
matching item of Gmail's own From menu, and that `getFromContactChoices` reads that menu's
items without opening it.

### 4.5 The send flow

The flow keeps one selected address, as now. An address that belongs to an ehlo entry is sent
by ehlo; any other is Gmail's. On a change of selection the flow sets Gmail's From, shows or
hides the chip, and in the second build sets the signature. The rest of the state machine is
untouched.

### 4.6 Messages to the service worker

New requests from the content script: report the aliases (and in the second build the
signature) seen for an account; open the options page with an address filled in; record a
dismissed nudge. The compose config returned to the content script gains each address's
color, signature and provider name, and the single `hasApiKey` becomes a per-address "ready"
flag. It also carries the signatures Gmail was seen to use for the account, which the content
script only compares against. The content script reads Gmail's aliases from the page itself,
so the stored list is for the options page only.

### 4.7 The options page

Rebuilt from small modules, one per piece of 3.10, each a function from data to DOM with its
events. Three things are pure and tested on their own: the filter file's contents, the reading
of DNS answers into found, missing or unclear, and the cleaning of signature HTML.

### 4.8 The panel, the badge and shared pieces (second build)

- **Health** is one pure function from an address, its connection, its last test and its last
  domain check to a level and a short label. The cards, the panel and the badge all use it.
- **Asking a tab who it is.** The content script answers a `who` message with its Gmail
  account, and a `show-sent` message by opening the search of 3.17. The panel and the badge
  send `who` to Gmail tabs; a tab that does not answer needs reloading. This uses the host
  permission ehlo already has.
- **The badge** lives in the service worker: one function that asks every Gmail tab and sets
  or clears that tab's badge.
- **The panel** is its own small page with a pure function from stored data and the tab's
  answer to what it lists.
- **Styles.** The colors of 3.14 are defined once, as CSS variables in a file the options page
  and the panel both load. The content script's stylesheet repeats the paper values, since it
  cannot share a file with them.
- **The tab that lost touch.** The content script's client raises a distinct error when the
  extension is gone, and the send flow words its message from that.

## 5. Privacy and permissions

- No new permission. The toolbar panel and badge need none: asking Gmail tabs who they are is
  covered by the host permission for `mail.google.com`.
- The domain check asks Google's public DNS service, `https://dns.google/resolve`, only on a
  button press. That service answers requests from any page (checked on 2026-12-13: it sends
  `Access-Control-Allow-Origin: *`), so ehlo needs no permission for it. The README and the
  setup guide say that the service learns the domain name.
- The aliases and signatures ehlo learns from Gmail are stored in the browser and go nowhere.
- ehlo still stores nothing about the messages it sends. "Sent with ehlo" is a Gmail search,
  not a list ehlo keeps.
- Nothing else changes: no server, no Google sign-in, keys out of the page's reach.

## 6. Look

Section 3.14 describes the look and where it applies. The values:

| | Light | Dark |
| --- | --- | --- |
| Background | `#fbfaf7` | `#1c1b19` |
| Card | `#ffffff` | `#262522` |
| Text and primary button | `#1c1b19` | `#f3f1ea` |
| Border | `#e9e6df` | `#3a3835` |
| Muted text | `#6f6a60` | `#a9a498` |

Status chips are green (`#1e6b3a` on `#eef6ee`), amber (`#8a5a00` on `#fef7e0`) and red
(`#b3261e` on `#fce8e6`). The logo's orange is `#ff5a36`. The wordmark is set in the system's
monospace face, and everything else in the system's own font.

Inside Gmail, the From row, its dropdown and the chip follow Gmail: Roboto, Gmail's grays,
rounded menus with a soft shadow, 14-pixel text. The only color they add is the address's own.

Earlier mockups are kept in `.superpowers/brainstorm/` as `compose-look.html` (the dropdown),
`cue-v2.html` (option A, the chip) and `options-layout.html` (option A).

## 7. Testing

- Unit tests for the list builder and the starting selection: every row of 3.2 and every rule
  of 3.4, including an address in both lists, different letter case, and both sides of the
  February date.
- Unit tests for the flow: a Gmail entry sets Gmail's From and leaves the send to Gmail; an
  ehlo entry takes the send and sets Gmail's From to the same address when Gmail offers it and
  to the account address when it does not; the fallback button names Gmail's From; a refused
  change keeps the selection; Gmail's own change is followed only on a Gmail entry.
- Unit tests for the one-time conversion, for sending with two connections, and for each
  `not_configured` case.
- jsdom tests for the From component (mouse, keyboard, roles), the chip, and the signature
  swap including "user edited it, leave it".
- Unit tests for the filter file, the DNS reading and the signature cleaner, with hostile input
  for the cleaner.
- Unit tests for address health, for what the panel lists in each situation of 3.15, and for
  when the badge shows. jsdom tests for the notice card (dot per kind, bold addresses, actions,
  ×) and for the countdown (Escape cancels).
- The manual checklist also gains: the panel on a Gmail tab, on another tab and on a tab that
  needs reloading; the badge appearing and clearing; the options page and panel in the dark
  theme; "Sent with ehlo" in the sidebar, on the notice and in the panel; notices on Gmail's
  light and dark themes.
- The manual checklist gains: one From row with a Gmail alias present; choosing each kind of
  entry and checking who sent the message; reply auto-selection with and without an alias;
  the chip in a compose window, an inline reply and a narrow window; that the address area
  still collapses while writing; that an error notice does not push the Send row out of
  the window; importing the filter file into Gmail; a
  domain check against a domain with a known gap; a signature switching with From.

## 8. What the probe settled

Spike 0.0.9 in live Gmail, 2026-12-12:

| Question | Observed |
| --- | --- |
| Which element is Gmail's From row, and does hiding it keep the layout intact? | `tr.bzf.zm` in the `.GS` table, holding `label.gO.zl` "From" and a `div[role="button"][aria-haspopup="true"]`. Hidden with `display: none`, the window looked right |
| Does `setFromEmail` work while that row is hidden? | Yes. `input[name="from"]` changed both ways, and `fromContactChanged` fired each time. It also fires once when the window opens |
| What is the signature block? | `div.gmail_signature[data-smartmail="gmail_signature"]` in the body. It did not change when Gmail's From changed, in an account with one signature |
| Where does InboxSDK's status bar land? | In a compose window it pushed the Send row partly out of the window. Not usable. Hence the chip (3.5) |
| What does InboxSDK's recipient row do to the address area? | It stays visible while writing, but so does the To row, with a stray "Recipients" line, and its text sits lower than its label. Hence ehlo's own row (4.4) |

Still to be seen, in the first build's manual checklist: that the address area collapses
normally with ehlo's own row in it, where the chip sits in a narrow window, and that an error
notice leaves the Send row in view.

Resend's DNS record names were read from its documentation on 2026-12-13 (3.11).

Seen in live Gmail by the owner on 2026-12-14, with the look plan built:

| Question | Observed |
| --- | --- |
| Does a copy sent to the plus-address reach the mailbox, and does `deliveredto:` find it? | Yes. Searching `deliveredto:<plus-address>` listed the copies |
| Does Gmail import the generated filter file? | Yes, and it created the `Sent with ehlo` label by itself |
| Where does the "Sent with ehlo" item land in the sidebar? | Directly under Sent, as intended |
| Do sidebar icons inherit the theme's text color? | No. The icon slot keeps a dark default on a dark theme, so ehlo's icon copies the color of its item's name |
| Is mail from a brand-new sending address trusted by Gmail? | Not at first. Test messages from a new address on a domain without a DMARC record were delivered and filed as spam. Hence "test sent" instead of "test passed", and the domain check (3.11) |

The owner ran the signature checks of the manual checklist (items 79 to 94) in live Gmail on
2026-12-14 and reported that everything works: switching, sending, replying, an untouched
window, and a signature that is the same in Gmail and in ehlo. Not recorded in more detail:
whether Gmail swaps a signature at the moment its From changes or a moment later (the code
handles both), and how an account with a Gmail signature per address behaves, which needs
such an account to see.

## 9. Order of work

Four plans.

1. **The first build** fixes what the owner saw and is what must exist before January. Built
   and running in real Gmail.
2. **ehlo's look.** The logo and icons; the paper-and-ink styles; the notices, message line
   and countdown; the `+ehlo` copy, the filter file and "Sent with ehlo"; the options page as
   address cards, with what the page can already do; the toolbar panel and badge.
3. **The domain check and getting started.** The check adds a panel and a chip to the address
   card built in plan 2. The walkthrough and the guides lean on it.
4. **Signatures.** A panel on the card, and the swap inside the compose window. Last, because
   it is the part that reaches furthest into Gmail's page and needs its own live checks.

Plans 3 and 4 are written after plan 2 is running, because their features live on the cards
that plan 2 builds.
