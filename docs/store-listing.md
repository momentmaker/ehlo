# Chrome Web Store listing

What to enter in the developer dashboard when ehlo is submitted. The title and the summary on
the listing cannot be typed there: they are `name` and `description` in `manifest.json`, so
changing either means a new version.

## Store listing

**Title (from the package):** ehlo: Send mail as your own domain in Gmail

**Summary (from the package):** Keep sending from your own address in Gmail when "Send mail
as" is gone. Uses your own Resend account. No server, no sign-in.

**Category:** Communication

**Language:** English

**Description:**

```
Keep sending from your own address in Gmail.

In January 2027 Gmail removes "Send mail as" for addresses Google does not host. If you write
from you@yourdomain.com inside Gmail today, that stops. ehlo puts the choice back: one From
control in Gmail's compose window. Pick your own address, press Send as you always have, and
ehlo hands the message to your own Resend account, which sends it for your domain.

What you get
• One From control that lists your Gmail address and your own addresses, and says how each is sent
• A few seconds to cancel every send
• A signature per address, swapped in when you choose it
• A copy of everything you send, kept in Gmail under "Sent with ehlo"
• A color per address, so you see which one a message leaves as
• A check of your domain's mail records (DKIM, SPF, DMARC) with plain advice for each gap
• Several Gmail accounts, several domains
• If you turn it on: an AI agent drafts, you read and approve, ehlo sends the messages one at a
  time

What it takes
• Your own domain, with access to its DNS settings
• A free Resend account and a key limited to sending
• About fifteen minutes, once. The guide walks through it: https://ehlo.orchurate.com/guide/

What it does not do
• It only sends. Receiving mail for your domain in Gmail keeps working through the forwarding
  you already have.
• It does not work in the Gmail mobile apps or in other browsers.

Private by construction
• No server of ours: the message goes from your browser to Resend, with your key
• No Google sign-in, no account, no analytics in the extension
• Your key stays in your browser and is never given to Gmail's page
• Open source under the MIT license: https://github.com/momentmaker/ehlo

If ehlo cannot read something, it does not send and it does not fall back to your Gmail
address. It tells you what failed.
```

**Homepage:** <https://ehlo.orchurate.com>

**Support:** <https://github.com/momentmaker/ehlo/issues>

## Pictures

All in `store/images/`, made by `npm run store-images` from `store/scenes.ts`. Each one is drawn
with the extension's own interface around made-up people and an example domain.

| Field                           | File                                                                         |
| ------------------------------- | ---------------------------------------------------------------------------- |
| Store icon, 128 by 128          | `icon-128.png` (the logo with the clear space the store asks for)            |
| Screenshot 1                    | `screenshot-1-from.png`: the From list, open                                 |
| Screenshot 2                    | `screenshot-2-send.png`: the countdown, with Cancel                          |
| Screenshot 3                    | `screenshot-3-signatures.png`: two addresses, two signatures                 |
| Screenshot 4                    | `screenshot-4-check.png`: the domain check, with advice for a missing record |
| Screenshot 5                    | `screenshot-5-yours.png`: what leaves the browser, and what does not exist   |
| Small promo tile, 440 by 280    | `promo-small-440x280.png`                                                    |
| Marquee promo tile, 1400 by 560 | `promo-marquee-1400x560.png`                                                 |

`github-social-1280x640.png` is made by the same command but is not for the store. It is the
picture GitHub shows when the repository is shared: upload it under **Settings → General →
Social preview** on the repository.

`readme-review.png` is not for the store either, which takes five screenshots at most. It shows the
review page in the README. `npm run store-images -- review` takes that one picture and leaves the
others as they are.

## Privacy practices

**Single purpose:**

```
ehlo lets a person keep sending email from an address on their own domain inside Gmail. It adds
a From control to Gmail's compose window and, when one of the person's own addresses is chosen,
sends the message through the person's own Resend account instead of through Gmail. The message
is written in Gmail or, if the person turns this on, drafted by a program on their own computer
and approved by them on ehlo's review page, unless they allow a batch without review.
```

**Why each permission is needed:**

| Permission                                             | Justification                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`                                              | Keeps the person's addresses, signatures, settings and Resend API key in the extension's own storage on their computer. Nothing is synced or sent anywhere.                                                                                                                                                                                                         |
| `scripting`                                            | Reads one value from Gmail's page (which Gmail account the tab is signed in to) and loads the bundled library that finds Gmail's compose windows.                                                                                                                                                                                                                   |
| `declarativeNetRequest`                                | A static rule that blocks the bundled InboxSDK library's usage reports to its maker, so that using ehlo reports nothing to anyone.                                                                                                                                                                                                                                  |
| `nativeMessaging` (optional)                           | Asked for only when the person turns on Agents. It lets the ehlo command on their own computer hand the extension drafts of messages, which the person reads and approves before they are sent from their own address. A separate switch, off by default, lets one batch within an hour go out without that review. The program gets no key and nothing from Gmail. |
| Host `https://mail.google.com/*`                       | Gmail itself. The content script adds the From control to compose windows and reads the message the person is about to send.                                                                                                                                                                                                                                        |
| Host `https://mail-attachment.googleusercontent.com/*` | Where Gmail keeps attachments. The service worker downloads the attachments of the message being sent, so they can be included.                                                                                                                                                                                                                                     |
| Host `https://api.resend.com/*`                        | Resend's API. The message is posted there with the person's own key, so that Resend delivers it for their domain.                                                                                                                                                                                                                                                   |

**Remote code:** No. All code is in the package, including the InboxSDK library and its page
script (`pageWorld.js`).

**Data use.** The project receives nothing: there is no server, no account and no analytics in
the extension. The dashboard's question is still answered with ticks, because the store's own
FAQ counts more than what reaches the developer: an extension must disclose what it handles
"even when data is processed or stored locally on a user's device and is not transmitted to
external servers or third parties", and "handle" means "collecting, transmitting, using, or
sharing". Tick three:

- **Personally identifiable information.** The person's own names and addresses are kept in
  the extension's settings, and the messages it sends carry the addresses of their recipients.
- **Authentication information.** The person's Resend API key is stored on their computer and
  sent only to Resend, to authorize their own sends.
- **Personal communications.** The content of a message the person sends from their own address
  is read from Gmail's page and sent to Resend, under their own account, to deliver it.

Leave the rest unticked: health, financial, location, web history, user activity and website
content are not handled.

Then certify all three statements: the data is not sold, not used or transferred for purposes
unrelated to the single purpose, and not used to determine creditworthiness or for lending.

**Privacy policy:** <https://ehlo.orchurate.com/privacy/>

## Test instructions

The dashboard has a username, a password and 500 characters of instructions. ehlo has no login
of its own, so the two fields are free for what a reviewer needs to send one message: an
address on a verified domain, and a Resend key.

**With a key for the reviewer** (recommended). Make a Resend key for this purpose only, with
"Sending access" for one domain, and delete it once the listing is approved.

- **Username:** an address on that domain
- **Password:** the key
- **Additional instructions:**

```
ehlo has no login of its own. To test: open Gmail, click ehlo's toolbar icon, then "Set up your first address". Enter your Gmail address, the address given above as Username, any name, and the Resend key given above as Password. Press "Send test". Then reload Gmail, compose, choose that address in From and press Send: a 5-second countdown, then a "Sent as" notice. A demo of the same interface needs no account: https://ehlo.orchurate.com
```

**Without one.** Leave username and password empty.

```
ehlo has no login of its own. Sending needs the tester's own free Resend account (resend.com) with a verified domain: in ehlo's options add an address on that domain and a Resend key with "Sending access", press "Send test", then reload Gmail and choose the address in From. Without a key the options page and its forms can still be seen. A demo of the same interface, built from the extension's code, needs no account: https://ehlo.orchurate.com
```

## The listing

Public since 2026-12-15 at
<https://chromewebstore.google.com/detail/ehlo-send-mail-as-your-ow/inbkimnoaijaphbghaplhkanjdbeenbp>.

The same address is `storeUrl` in `site/config.ts`, which the site's install button opens, and
it is written out in section 3 of `docs/setup.md` and in the README. A test keeps the first two
in step.
