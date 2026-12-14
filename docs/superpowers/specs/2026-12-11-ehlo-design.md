# ehlo — design

Date: 2026-12-11
Status: draft for review

The project name is `ehlo`, always lowercase.

## 1. Purpose

In January 2027 Gmail removes "Send mail as" for addresses not hosted by Google
([Google's notice](https://support.google.com/mail/answer/17101213)). People who read mail in a
free Gmail account and reply as `you@yourdomain.com` lose the sending half of that setup.
Forwarding into Gmail keeps working.

ehlo is an open-source Chrome extension that puts the sending half back. It adds a From control
to Gmail's compose window, and when a custom-domain address is selected it sends the message
itself through the user's own Resend account instead of letting Gmail send it.

The trust model is the product:

- No server run by the project. The only network destination for message content is Resend.
- No Google sign-in and no Gmail API scopes.
- The user's Resend key stays in the browser.
- MIT licensed, with the source public so the above can be checked.

## 2. Scope

### In the first version

- One or more sending addresses per Gmail account, each with a display name, an optional
  reply-to, and a default flag.
- A From control in every compose window: new message, reply, forward.
- Auto-selection on reply: the address the original message was sent to.
- Send takeover for custom addresses: To, Cc, Bcc, subject, HTML body, collapsed quoted text,
  inline images, file attachments, reply threading headers, and a blind copy to the user's Gmail.
- Undo send: a countdown with a cancel button.
- Fail closed: the extension never lets a message leave as `@gmail.com` without an explicit click.
- A wrong-From warning when replying as `@gmail.com` on a thread addressed to a custom address.
- An options page for addresses, the Resend key, the undo delay and the blind-copy switch,
  with a "Send test message" button per address that sends a real message through Resend to
  the user's Gmail.
- A setup guide: Resend domain and DNS, the key, the Gmail filter for blind copies, forwarding.

### Not in the first version

Gmail mobile apps, Firefox, providers other than Resend, schedule send, per-address signatures,
a copy in Gmail's real Sent folder (needs restricted Gmail API scopes), a DNS checker, importing
existing Send-as settings, passphrase encryption of the key.

## 3. What the spike proved

A throwaway extension (`spike/`, to be deleted) was run against a live Gmail account on
2026-12-11. Everything below was observed, not assumed.

| Need | Result | Mechanism |
| --- | --- | --- |
| Detect compose windows | Works | InboxSDK `Compose.registerComposeViewHandler` |
| Block Gmail's own send | Works | InboxSDK `presending` event, `event.cancel()`; `sendCanceled` fired, no `sending` or `sent` |
| Recipients, subject, body HTML | Works | InboxSDK `getToRecipients` / `getCcRecipients` / `getBccRecipients` / `getSubject` / `getHTMLContent` |
| Collapsed quoted text on replies | Works | Not in the body HTML. Held in the compose form's hidden input `uet` (7,006 characters in the test, containing `gmail_quote`) |
| Which message a reply targets | Works | Hidden input `rm`, value `#msg-f:<decimal id>` |
| Original message's threading headers | Works | `GET <base>?ik=<ik>&permmsgid=<id>&view=om` (Show original) and `...&view=att&disp=comp&safe=1&zw` (raw download) both returned `Message-ID`, `In-Reply-To`, `References` |
| The account key `ik` those URLs need | Works one way only | `window.GLOBALS[9]`, read by a script injected into the page's main world. Scanning links and page HTML found nothing |
| Original message's recipients | Works | InboxSDK `MessageView.getRecipientsFull()` |
| File attachment bytes | Works | The attachment chip contains `a[href*="view=att"]`. Fetching it with the session returned the full file (548,880 bytes) from both the content script and the service worker. It redirects to `mail-attachment.googleusercontent.com` |
| Inline image bytes | Works | `img[src^="blob:"]` in the body, fetchable from the content script only. The content ID is in `data-surl="cid:…"` |
| Draft ID | Works | InboxSDK `getDraftID`; also hidden input `draft` |
| Blind copy joins the right Gmail conversation | **Not yet tested** | `spike/bcc-test.sh` |

InboxSDK loads with a registered app ID. It shows a warning banner with an unregistered one.

A second round on 2026-12-12 (spike 0.0.5) added:

| Need | Result | Mechanism |
| --- | --- | --- |
| Block InboxSDK's reporting | Works | A static `declarativeNetRequest` rule blocking `||inboxsdk.com`. InboxSDK still reached ready and still detected compose windows. The requests blocked were `api.inboxsdk.com/api/v2/events/oauth` and `/api/v2/errors` |
| Forward | Works | InboxSDK reports `isReply()` and `isForward()` both true. `rm` names the forwarded message. The forwarded content is in the body HTML (`gmail_quote gmail_quote_container`) and `uet` is empty |
| Forwarded attachments | Works | One chip per file, each holding `input[name="attach"]` and `a[href*="view=att"]` pointing at the original message. All five in the test downloaded in full from both the page and the service worker |
| A finished upload | Works | Same chip shape. The link's first child element holds the file name. A 6.9 MB PDF downloaded in full |
| Draft ID before the first save | Works | Hidden input `draft` is filled as soon as the compose window opens. InboxSDK's `getCurrentDraftID` is null until Gmail saves, so the form field is the source |
| `rm` against InboxSDK's message IDs | Works | `rm` is `#msg-f:<decimal>`, and the decimal is the legacy hexadecimal message ID |
| Size of the header fetch | Works | The Show original page was 38 KB for a 5.8 MB message. The raw download is the whole message, so only Show original is used |

A third round the same day (spike 0.0.8) settled the rest:

| Need | Result | Mechanism |
| --- | --- | --- |
| Quote after the user expands it | Works | Gmail moves the quote into the body and empties `uet`, so body plus `uet` never repeats it |
| Pictures in quoted text | Works | `img` with a `mail.google.com/…view=fimg…` source, `alt` holding the file name and `data-surl="cid:…"`. It sits in `uet` while collapsed and in the body once expanded. The content script downloaded it as `image/png`. Signature pictures are public `ci3.googleusercontent.com/mail-sig/…` addresses and need nothing |
| Detect an upload in progress | Works | Before the download link exists the chip passes through three states: uploading (a `role="progressbar"` element, no `attach` input), saving (progress bar again), and saved without a link for about 1.5 seconds (`attach` input, no `a[href*="view=att"]`) |
| Block Schedule send | Works | InboxSDK's `scheduleSendMenuOpening` fired on each attempt, and `cancel()` kept the date picker from opening |
| A place for error messages | Works | InboxSDK's `addComposeNotice` puts an element under the Subject row |
| Cover the compose window | Works | An absolutely positioned child of the compose element covered it once the element, whose position is `static`, was made `relative`. Not yet seen in an inline reply |
| Block rule limited to Gmail | Works | With `initiatorDomains: ["mail.google.com"]` the rule matched 7 to 19 times per five minutes |
| Layout of the Show original page | Known | A summary table, then one `pre#raw_message_text` holding the raw message. The summary's To row shares a line with the rows after it, so only the `pre` is read |
| Compose forms InboxSDK misses | None seen | One `input[name="composeid"]` per compose window InboxSDK reported, in a compose window and in an inline reply |
| `rm` at the moment a reply opens | Filled | No delay observed |
| Attachment download from the service worker | Works | 13.7 MB downloaded in full with `mail-attachment.googleusercontent.com` as the only extra host permission |

Reading InboxSDK's bundle (2.2.37) also settled two things without Gmail:

- An app ID is not a credential. It is `sdk_<name>_<first 10 hex digits of sha1(name)>` with a
  name of 5 to 15 characters, and InboxSDK checks it locally.
- InboxSDK has its own hook for Schedule send: `scheduleSendMenuOpening`, with `cancel()`,
  raised on Enter on the "More send options" button and on a click of the Schedule send item.

## 4. Behaviour

### 4.1 From control

A row labelled From sits with the recipient rows (InboxSDK `addRecipientRow`). It lists the
Gmail account's own address followed by the custom addresses configured for that account.

Initial selection:

1. Reply or forward: if any recipient of the original message is a configured custom address,
   select it.
2. Otherwise the default address, if one is marked default.
3. Otherwise the Gmail address.

### 4.2 Sending

1. The user presses Send (button or keyboard shortcut).
2. From is the Gmail address: ehlo does nothing. Gmail sends. See 4.4 for the one exception.
3. From is a custom address: ehlo cancels Gmail's send and validates the draft (4.3).
4. ehlo reads the draft: recipients, subject, body, collapsed quote, inline image bytes,
   attachment links, and on a reply the original message's threading headers.
5. The compose window is covered by an overlay: "Sending as `<address>` in N s — Cancel".
   The window stays open so nothing is lost if the send fails.
6. Cancel returns the compose window to editing. Nothing was sent.
7. When the countdown ends, the service worker downloads the attachments, assembles the
   message (section 6) and sends it through Resend.
8. Success: ehlo discards the draft, closes the compose window, and records the draft ID in a
   short "already sent" list.
9. Failure: the overlay is removed and the error is shown in the compose window. The draft is
   untouched.

### 4.3 Validation before sending

The send is refused, with the reason shown, when:

- there is no recipient in To (Resend requires at least one To address, so a message with
  only Cc or Bcc recipients is refused);
- an attachment is still uploading (a chip exists without a download link);
- there are more than 50 recipients across To, Cc and Bcc, counting the blind copy;
- no Resend key is configured;
- the draft ID is in the "already sent" list (the user may confirm and send again).

One limit is checked later, by the service worker once it has downloaded the attachments:
attachments and inline images together must not exceed 25 MB. A message over the limit is not
sent, and the draft stays open with the reason shown.

### 4.4 Fail closed

ehlo never sends from the Gmail address on the user's behalf. When it cannot do its job it
blocks and explains. Sending from Gmail instead is always a button the user presses.

| Situation | Behaviour |
| --- | --- |
| Custom address selected and a required read fails (body, recipients, attachment bytes, inline image bytes) | Block. Show which read failed. Offer "Send from Gmail address instead" |
| Reply, and the threading headers cannot be read | Block. Offer "Send without threading" and "Send from Gmail address instead" |
| Resend rejects the message or the network fails | Keep the draft open with the error. Offer Retry |
| Custom address selected and the user chooses Schedule send from Gmail's "More send options" menu | Block it before the schedule dialog opens. Explain that Schedule send is not supported for custom addresses and that choosing the Gmail address in From allows it |
| InboxSDK fails to load or finds no compose window | No From control appears. A banner on the Gmail page says ehlo is not active and that mail will go out from the Gmail address |
| From is the Gmail address, on a reply to a thread addressed to a custom address | Ask before sending: "This conversation was sent to `<address>`. Send from Gmail anyway?" |
| A reply where ehlo does not yet know, or could not read, who the original message was sent to, and the user has not picked From themselves | Block the first Send and ask the user to check the From address. The next Send goes ahead with whatever From shows |
| Send pressed while ehlo's settings are still loading | Block, say so, and offer "Send from Gmail address instead". The message clears once settings arrive |
| The draft, the sent-draft check or the original headers are slow to read | The compose window shows "Preparing to send as `<address>`" with Cancel. Cancel returns to editing and a late result is ignored |
| The user changes From while an error is showing | The error and its buttons are cleared, so no button acts on a stale choice |
| A draft gets a new compose window: an inline reply is popped out, or a draft is closed and reopened | The From address the user chose for that draft is restored. It is stored per draft ID, the 50 most recent, so the new window does not fall back to the Gmail address |
| The compose window closes while ehlo is preparing or counting down | Nothing is sent, and a notice on the page says so and that the message is in Drafts. Gmail sends in that situation, so silence would read as "sent" |
| A send fails after its compose window has closed | The failure is shown as a notice on the page, since there is no window left to show it in |
| A send succeeds | A "Sent as `<address>`" notice is shown on the page for ten seconds. Without it the only feedback is Gmail's "Draft discarded" |
| Two copies of ehlo are active on the same Gmail page | The second one does nothing except show a notice, so a message is never sent twice |

### 4.5 Leaving the page mid-send

While a send is in progress, closing or reloading the tab triggers the browser's leave-page
prompt. The service worker completes the request regardless. If the page was gone when the
result arrived, the draft ID is still recorded as sent, so reopening that draft and pressing
Send triggers the "already sent" confirmation.

## 5. Architecture

Chrome Manifest V3. One content script on `mail.google.com`, one service worker, one options
page. TypeScript throughout.

```
src/
  gmail/        the only code that touches Gmail's page or InboxSDK
  message/      pure: turns a draft into a provider-neutral message
  send/         the send flow state machine
  providers/    provider interface and the Resend implementation
  settings/     storage schema and access
  background/   service worker: message routing, provider calls, attachment fetches
  options/      options page
```

### 5.1 `gmail/`

Wraps InboxSDK and the form-field reads from section 3 behind one interface. Nothing outside
this folder imports InboxSDK or queries Gmail's DOM.

```ts
interface ComposeHandle {
  isReply(): boolean;
  originalRecipients(): Promise<string[]>;
  readDraft(): Promise<Draft>;
  replyContext(): Promise<ReplyContext>;
  onSendRequested(handler: (request: SendRequest) => void): void;
  showFromControl(options: FromOption[], selected: string, onChange: (address: string) => void): void;
  showOverlay(overlay: OverlayState | null): void;
  showError(message: string, actions: ErrorAction[]): void;
  clearError(): void;
  sendWithGmail(): void;
  discardAndClose(): void;
  onClosed(handler: () => void): void;
}

interface SendRequest {
  kind: 'send' | 'schedule';
  cancel(): void;
}
```

`readDraft` and `replyContext` throw a typed error naming the read that failed. `readDraft`
never returns a partial draft. Every promise the handle returns must settle: an implementation
puts its own time limit on anything that waits on Gmail or the network and rejects when it
runs out. The send flow reloads its settings at the start of every custom send, so a key or
address added in the options page takes effect without reopening the compose window. A `Draft` carries inline image bytes and attachment links, not
attachment bytes.

The interface itself lives in `send/`, with its consumer. `gmail/` implements it.

How `gmail/` answers, decided after the second spike round:

- `isReply()` is true whenever `rm` names a message, so it covers forwards. A forward carries
  the same threading headers as a reply, which keeps the blind copy in the original
  conversation.
- `originalRecipients()` and `replyContext()` share one fetch of the original message's Show
  original page, cached per message: the `To` and `Cc` headers give the recipients, and
  `Message-ID`, `In-Reply-To` and `References` give the threading. This works when the
  conversation is not on screen, which InboxSDK's `MessageView` does not.
- The draft ID comes from the hidden input `draft`.
- A send request of kind `send` comes from InboxSDK's `presending`, and one of kind `schedule`
  from its `scheduleSendMenuOpening`.
- `sendWithGmail()` calls InboxSDK's `send()`, which clicks Gmail's Send button and so raises
  `presending` again. `gmail/` lets exactly that one event through and drops the permission
  after a moment if no event came, so a later Send cannot slip past ehlo.
- Reading the same unchanged draft twice returns identical data, because the retry rule in
  section 6 compares drafts.
- `readDraft` refuses when a recipient field still holds text that is not yet an address chip.
  Gmail turns that text into a recipient as it sends, and ehlo has stopped Gmail's send, so
  the address would otherwise be dropped without a word.
- Inline images are any `img` in the body or the collapsed quote whose source is a `blob:` URL
  or a picture address Gmail itself makes: this account's path on `mail.google.com` with
  `view=fimg` or `view=att`. Each is downloaded in the content script and sent as an inline
  attachment, so the outgoing HTML holds no address that is broken for the recipient or
  discloses `ik`. One that cannot be downloaded fails the read, with a message that says to
  remove the picture. Any other `mail.google.com` address in an `img` came from whoever wrote
  the quoted mail. ehlo neither fetches nor rewrites it, so a sender cannot make ehlo request
  arbitrary Gmail pages or block every reply with one tag.
- `readDraft` judges unfinished recipient text as it was at the instant Send was pressed.
  Showing the overlay moves focus out of the field, and what Gmail does to the text then is
  not something ehlo should depend on.

### 5.2 `message/`

Pure functions with no browser APIs and no DOM, so they run in the service worker.

```ts
function buildMessage(input: {
  draft: Draft;
  identity: Identity;
  reply: ReplyContext | null;
  blindCopyTo: string | null;
  attachments: OutgoingAttachment[];
}): OutgoingMessage;
```

`attachments` are the file attachments the service worker has already downloaded.

### 5.3 `send/`

A state machine per compose window:
`loading → idle → validating → countdown → sending → sent`, with every failure returning to
`idle`. Cancel moves `countdown → idle`. It runs in the content script and depends on a
`ComposeHandle`, a config loader, a countdown, and a `send` function that forwards the draft to
the service worker. All are injected, so the whole flow is tested with fakes.

The decision to block Gmail's send is made synchronously inside the send-request handler,
because that is the only moment Gmail's send can be cancelled.

### 5.4 `providers/`

```ts
interface Provider {
  send(message: OutgoingMessage, apiKey: string, idempotencyKey: string): Promise<SendResult>;
}

type SendFailureKind =
  | 'auth' | 'domain' | 'rejected' | 'rate_limited' | 'network'
  | 'too_large' | 'attachment_read' | 'invalid_draft' | 'not_configured';

type SendResult =
  | { ok: true; providerId: string }
  | { ok: false; kind: SendFailureKind; detail: string };
```

The Resend implementation calls `POST https://api.resend.com/emails` from the service worker
and produces the first five kinds. The service worker's send handler produces the other four.

### 5.5 `settings/` and storage

`chrome.storage.local`, restricted to extension contexts with
`setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })` so the content script, which shares a
process with Gmail's page, cannot read it. The content script asks the service worker for the
addresses and settings it needs. The key never leaves the service worker.

```ts
interface Identity {
  id: string;
  gmailAccount: string;
  address: string;
  displayName: string;
  replyTo: string | null;
  isDefault: boolean;
}

interface Settings {
  undoSeconds: number;   // 0–30, default 5
  blindCopy: boolean;    // default true
}
```

Stored keys: `identities`, `settings`, `resendApiKey`, `sentDraftIds` (the 50 most recent),
`fromByDraft` (the From address chosen for each of the 50 most recent drafts).

### 5.6 `background/`

The service worker:

- answers the content script's requests for addresses and settings, never including the key;
- on a send request, downloads attachment bytes from Gmail's attachment URLs (it can, per the
  spike, and this avoids passing large files through extension messaging), refusing any URL
  that is not on `https://mail.google.com`;
- enforces the 25 MB limit, assembles the message, calls the provider, and records the draft
  ID as sent;
- reads `ik` by injecting a one-line function into the page's main world.

Inline image bytes are read in the content script, because `blob:` URLs belong to the page, and
are passed to the service worker base64-encoded.

### 5.7 Permissions

```
permissions:       storage, scripting, declarativeNetRequest
host_permissions:  https://mail.google.com/*
                   https://mail-attachment.googleusercontent.com/*
                   https://api.resend.com/*
```

`declarativeNetRequest` is there only for the one static rule that blocks InboxSDK's reporting
(section 8).

## 6. Message assembly

| Field | Rule |
| --- | --- |
| `from` | `Display Name <address>` from the selected identity |
| `to`, `cc` | As in the draft |
| `bcc` | As in the draft, plus the Gmail account's `+ehlo` address when blind copy is on (changed by section 3.12 of the unified-From spec; originally the plain address) |
| `reply_to` | The identity's reply-to, when set |
| `subject` | As in the draft |
| `html` | The body HTML, followed by the collapsed quote (`uet`) when present |
| `text` | A plain-text rendering of the same HTML |
| Inline images | Each `blob:` image becomes an attachment with `content_id` taken from `data-surl`, and its `src` is rewritten to `cid:<id>` |
| Attachments | One per attachment chip: file name from the chip, bytes from the download link |
| `In-Reply-To` | Replies only: the original message's `Message-ID` |
| `References` | Replies only: the original's `References` (or its `In-Reply-To` if it has none), followed by its `Message-ID` |

An attempt whose outcome is uncertain must never produce two emails. An outcome is uncertain
when the request failed outright or timed out, when Resend answered with a server error, with
a success status but no message ID, or with "another request with this key is in progress".
After such an attempt, the next send of the same message reuses its idempotency key, whether
the user presses Retry or presses Send again. "The same message" means the draft as read from
the screen at that moment, the same sending address and the same threading headers. If any of
those changed, it is a new message with a new key. Retry always re-reads the draft, so what is
sent is what is on screen. A definite rejection or a success clears the remembered key.

Requests to Resend and attachment downloads each have a two-minute time limit.

## 7. Errors shown to the user

| Provider result | Message |
| --- | --- |
| `auth` | "Resend rejected the API key. Check it in ehlo's options." |
| `domain` | "Resend says `<domain>` is not verified for sending." |
| `rejected` | Resend's own error text |
| `rate_limited` | "Resend's sending limit was reached. Try again shortly." |
| `network` | "Could not reach Resend. Nothing was sent as far as ehlo can tell." with Retry |
| `too_large` | "Attachments total more than 25 MB, so nothing was sent." |
| `attachment_read` | "ehlo could not download an attachment from Gmail, so nothing was sent." followed by which file and why, with "Send from Gmail address instead" |
| `invalid_draft` | "ehlo could not assemble this message, so nothing was sent." followed by the detail |
| `not_configured` | "This address or its key is no longer set up in ehlo's options." |

## 8. Privacy

What leaves the browser:

- The message, to Resend, using the user's key.
- InboxSDK's reporting to `api.inboxsdk.com`, unless blocked. Reading its bundle (version
  2.2.37) shows two channels: error reports, and usage events that carry a hash of the user's
  email address, a session ID, the extension ID and the app ID. Its options expose no switch
  for either. The plan is to block both with a static `declarativeNetRequest` rule shipped in
  the extension, then confirm against live Gmail that InboxSDK still works and that no request
  to `inboxsdk.com` leaves the page. Whatever cannot be blocked is stated plainly in the
  README. Because InboxSDK is confined to `gmail/`, replacing it with a small adapter built on
  the form fields from section 3 stays possible.

Nothing else. No analytics, no remote configuration owned by the project.

The block rule was confirmed on 2026-12-12 (section 3). The shipped rule is limited to requests
made from `mail.google.com`, so it does not interfere with InboxSDK's own website.

### InboxSDK app ID

The app ID is committed to the source as a constant. It is not a secret: it ships in clear
text inside every copy of the extension, anyone can compute a valid one (section 3), and with
the block rule in place it is never sent anywhere. Injecting it at build time would only make
the published build differ from what the source produces, which works against the audit
story. A production ID with an ehlo name is registered before the first release and replaces
the spike's ID in that one constant.

The secrets a release pipeline does need are the Chrome Web Store publishing credentials.
Those live in the CI provider's secret store and never in the repository.

## 9. Testing

Unit tests (Vitest), no browser needed:

- `message/`: every row of the table in section 6, including a reply whose original has no
  `References`, a draft with no quote, and inline images.
- `send/`: each transition, with fake `ComposeHandle` and provider. Cancel during countdown
  sends nothing. A failed read never reaches the provider. A closed compose window during
  countdown sends nothing.
- `providers/`: Resend request shape and the mapping of each HTTP status to a `SendResult` kind,
  with `fetch` faked.
- `settings/`: defaults, validation of addresses and `undoSeconds`.

Manual checklist for `gmail/`, run against a real Gmail account before each release and kept in
`docs/manual-test.md`: new message, reply with collapsed quote, reply with expanded quote,
forward with an attachment, pasted inline image, attachment still uploading, undo, Resend
failure, Schedule send while a custom address is selected, second Gmail account.

## 10. Tooling and distribution

- TypeScript, esbuild, Vitest, ESLint, Prettier.
- `npm run build` produces an unpacked extension in `dist/`. `npm run package` produces a zip.
- Public GitHub repository under MIT, with load-unpacked instructions in the README.
- Chrome Web Store submission in parallel. Review time is outside the project's control, so the
  GitHub route must work on its own before January.

The build is split into two plans. Plan 1 is everything that does not touch Gmail's page:
tooling, `message/`, `providers/`, `send/`, `settings/`, `background/` and `options/`, ending
with an options page that can send a real test message through Resend. Plan 2 is `gmail/`, the
content script wiring, the InboxSDK block rule, the manual checklist, the docs and the release.
Plan 2 is written after the probes in section 11 have been run.

## 11. To verify during the build

These are known unknowns with a planned check, not gaps in the design.

1. **Blind copy threading.** Run `spike/bcc-test.sh`, reply from the outside mailbox, and
   confirm the reply joins the blind copy's conversation in Gmail. If it does not, the copy
   still exists but as a separate conversation, and the setup guide must say so.
2. **InboxSDK reporting.** Settled 2026-12-12: the block rule works and InboxSDK keeps
   working, including once the rule is limited to requests made from `mail.google.com`.
3. **`ComposeView.discard()`.** Settled 2026-12-11: it fires `discard` then `destroy`, closes
   the compose window, and the draft is gone from Drafts.
4. **Schedule send.** Settled 2026-12-11: Schedule send does **not** reach the `presending`
   hook. Two scheduled sends produced no `presending`, `sending` or `sent` event, only
   `destroy`. It therefore has to be blocked in the page: `gmail/` intercepts activation of
   the "More send options" button and raises a `schedule` send request, which the send flow
   cancels when a custom address is selected. The button observed is
   `div[role="button"][aria-haspopup="true"]` with `aria-label="More send options"`, inside
   the send-button container `div.dC`. The label is English-only, so the match must not rely
   on it alone. InboxSDK turned out to have a hook for exactly this,
   `scheduleSendMenuOpening` (section 3), which the first spike did not listen for. Settled
   2026-12-12: it fires in live Gmail and `cancel()` stops the schedule dialog, so `gmail/`
   uses it and intercepts nothing itself.
5. **`addRecipientRow`.** Settled 2026-12-11: the row renders in a compose window, directly
   under Gmail's own From row, and in an inline reply. In the inline reply it sits slightly
   too low, which Plan 2 corrects with styling.
6. **After the cutoff.** Once Gmail removes third-party Send as, re-run the manual checklist:
   the compose form's fields may change.
7. **The name.** Check `ehlo` against the Chrome Web Store, domains and trademarks.
8. **Expanded quote.** Settled 2026-12-12: the quote is in the body only (section 3).
9. **Pictures in quoted text.** Settled 2026-12-12: they are downloadable Gmail addresses
   (section 3).
10. **An upload in progress.** Settled 2026-12-12: three states, all detectable (section 3).
11. **Where ehlo's messages appear.** Settled 2026-12-12 for a compose window (section 3).
    The inline reply is checked by the manual checklist.
12. **Long uploads from the service worker.** Chrome may stop a service worker whose `fetch`
    has not answered within 30 seconds. A message with large attachments on a slow connection
    could hit that. The manual checklist sends a 20 MB attachment. If it fails, the upload
    moves to an offscreen document.

## 12. Later

Schedule send through Resend's `scheduled_at`, per-address signatures, more providers behind
the `Provider` interface, Firefox, a DNS checker, importing existing Send-as settings before
Google removes them, an optional Gmail API mode that files the copy in the real Sent folder,
passphrase encryption of the key.
