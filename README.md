<p align="center">
  <img src="icons/icon-128.png" width="72" height="72" alt="ehlo logo" />
</p>

<h1 align="center">ehlo</h1>

<p align="center">
  <b>Send mail as your own domain in Gmail.</b><br />
  A Chrome extension that keeps your address in From when Gmail drops "Send mail as" in January 2027.<br />
  It sends through your own Resend account. No server, no sign-in.
</p>

<p align="center">
  <a href="https://ehlo.orchurate.com"><b>Website</b></a> ·
  <a href="https://ehlo.orchurate.com/guide/"><b>Setup guide</b></a> ·
  <a href="https://chromewebstore.google.com/detail/ehlo-send-mail-as-your-ow/inbkimnoaijaphbghaplhkanjdbeenbp"><b>Add to Chrome</b></a> ·
  <a href="https://ehlo.orchurate.com/privacy/"><b>Privacy</b></a>
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/ehlo-send-mail-as-your-ow/inbkimnoaijaphbghaplhkanjdbeenbp"><img src="https://img.shields.io/chrome-web-store/v/inbkimnoaijaphbghaplhkanjdbeenbp?label=chrome%20web%20store&color=1c1b19" alt="Version in the Chrome Web Store" /></a>
  <a href="https://github.com/momentmaker/ehlo/releases/latest"><img src="https://img.shields.io/github/v/release/momentmaker/ehlo?label=release&color=1c1b19" alt="Latest release" /></a>
  <a href="https://www.npmjs.com/package/ehlo-cli"><img src="https://img.shields.io/npm/v/ehlo-cli?label=ehlo-cli&color=1c1b19" alt="Version of the ehlo command on npm" /></a>
  <a href="https://github.com/momentmaker/ehlo/actions/workflows/site.yml"><img src="https://github.com/momentmaker/ehlo/actions/workflows/site.yml/badge.svg" alt="Site workflow status" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1c1b19" alt="MIT license" /></a>
  <img src="https://img.shields.io/badge/server-none-ff5a36" alt="No server" />
  <img src="https://img.shields.io/badge/tracking-none-ff5a36" alt="No tracking" />
</p>

<p align="center">
  <a href="https://ehlo.orchurate.com">
    <img src="store/images/screenshot-1-from.png" width="820" alt="A Gmail compose window with ehlo's From list open: a Gmail address and two addresses on your own domain, each marked with how it is sent" />
  </a>
</p>

## What this is

For years Gmail has let you write from an address on your own domain, such as
`you@yourdomain.com`, through its "Send mail as" setting. **In January 2027 Gmail removes that
for every address Google does not host.** Mail to your address still arrives. You just can no
longer choose it in From.

ehlo puts that choice back. It adds one From control to Gmail's compose window. Pick your own
address, press Send as you always have, and ehlo hands the message to
[Resend](https://resend.com), a mail service, under an account that is yours.

- **No server of ours.** The message goes from your browser to Resend, with your key.
- **No Google sign-in**, no account, no analytics in the extension.
- **Open source**, MIT license. Every line is in this repository.

You can try it without installing anything: the [website](https://ehlo.orchurate.com) runs a
demo built from the extension's own code, and checks your domain's mail records.

## What you get

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="store/images/screenshot-2-send.png" alt="A countdown over the compose window: Sending as ada@yourdomain.com in 4s, with a Cancel button" />
      <p><b>A few seconds to cancel.</b> Every send waits first, as long as you choose. Cancel with a click or the Escape key.</p>
    </td>
    <td width="50%" valign="top">
      <img src="store/images/screenshot-3-signatures.png" alt="Two compose windows, each with a different address and its own signature" />
      <p><b>A signature per address.</b> Each address has its own name, color and signature, swapped in when you choose it.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="store/images/screenshot-4-check.png" alt="A domain check showing DKIM and SPF found and DMARC missing, with the record to add" />
      <p><b>A check of your domain.</b> DKIM, SPF and DMARC, with plain advice for whatever is missing.</p>
    </td>
    <td width="50%" valign="top">
      <img src="store/images/screenshot-5-yours.png" alt="A diagram: your browser sends your message to Resend, and your domain's name to public DNS only when you check it" />
      <p><b>Nothing in between.</b> Your key stays in your browser and is never given to Gmail's page.</p>
    </td>
  </tr>
</table>

Also: a copy of everything you send, kept in Gmail under "Sent with ehlo"; several Gmail
accounts; several domains, each with its own key.

### An agent drafts, you approve

Let an AI agent write to fifteen people, each with a message of their own. It drafts with the
`ehlo` command. You read each message in the browser and change or skip any. Then ehlo sends them
one at a time from your address, with a pause you choose. The agent never holds your key and
cannot read your mail.

<p align="center">
  <a href="https://ehlo.orchurate.com/guide/agents/">
    <img src="store/images/readme-review.png" width="820" alt="ehlo's review page: four messages drafted by an agent, one of them skipped, the first one open with Edit and Skip below it, and a button that says Send 3 messages" />
  </a>
</p>

```sh
npm install -g ehlo-cli
ehlo setup
```

Then turn on **Agents** in ehlo's options, and have your agent run `ehlo guide`, which prints the
rules and the steps. `ehlo mcp` offers the same as an MCP server.

- **Off until you turn it on.** Sending without your review is a switch of its own. It lets one
  batch through, within the hour.
- **Mind who you write to.** Resend's rules allow mail only to people who agreed to hear from you,
  and it can close an account that breaks them. Whether your messages fit is yours to judge.
- **What it needs:** ehlo 1.1.0 or newer, Node 20 or newer, and macOS or Linux.

[The guide to agents](https://ehlo.orchurate.com/guide/agents/) has the rest.

## Install

**[Add ehlo to Chrome](https://chromewebstore.google.com/detail/ehlo-send-mail-as-your-ow/inbkimnoaijaphbghaplhkanjdbeenbp)** from the Chrome Web Store. Chrome keeps it up to date by itself.

<details>
<summary><b>Or install from a zip</b></summary>

1. Download `ehlo-<version>.zip` from the [latest release](https://github.com/momentmaker/ehlo/releases/latest) and unzip it.
2. Open `chrome://extensions`, turn on **Developer mode**, press **Load unpacked** and choose the unzipped folder.
3. Keep that folder. Chrome runs ehlo from it, and does not update it.

The guide says how to [update a copy installed this way](https://ehlo.orchurate.com/guide/#installing-from-a-zip-instead),
and how to [move from it to the store](https://ehlo.orchurate.com/guide/#moving-from-a-zip-to-the-store).

</details>

ehlo works in Chrome on a computer. It does not work in the Gmail mobile apps or in other
browsers.

## Set it up

About fifteen minutes, once. You need access to your domain's DNS settings.

|     | Step                                                                  | In the guide                                                                                                                            |
| --- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | Make sure mail to your address already reaches Gmail. ehlo only sends | [Before you start](https://ehlo.orchurate.com/guide/#before-you-start-replies-have-to-reach-you)                                        |
| 1   | Verify your domain in Resend by adding a few DNS records              | [Step 1](https://ehlo.orchurate.com/guide/#1-verify-your-domain-in-resend) · [Cloudflare](https://ehlo.orchurate.com/guide/cloudflare/) |
| 2   | Create a Resend key that can only send                                | [Step 2](https://ehlo.orchurate.com/guide/#2-create-a-key-that-can-only-send)                                                           |
| 3   | Install ehlo                                                          | [Step 3](https://ehlo.orchurate.com/guide/#3-install-ehlo)                                                                              |
| 4   | Add your address in ehlo's options and send a test                    | [Step 4](https://ehlo.orchurate.com/guide/#4-tell-ehlo-about-your-address)                                                              |
| 5   | Reload Gmail and choose your address in From                          | [Step 5](https://ehlo.orchurate.com/guide/#5-use-it)                                                                                    |

### Or let an AI assistant walk you through it

Paste this into an assistant such as Claude or ChatGPT. It points the assistant at
[instructions written for it](https://ehlo.orchurate.com/llms.txt), which tell it to go one step
at a time, never to ask for your key, and not to make up DNS values.

```text
Help me set up ehlo, a Chrome extension that keeps my own address
in Gmail's From. First read https://ehlo.orchurate.com/llms-full.txt
and follow its instructions for assistants.
My domain is: (your domain here)
```

## What leaves your browser

```mermaid
flowchart LR
  B["Your browser"] -- "your message, with your key" --> R["Resend"]
  B -. "your domain's name, only when you press Check domain" .-> D["Google's public DNS"]
```

That is all of it. There is no ehlo server, and the extension counts nothing.

ehlo uses [InboxSDK](https://www.inboxsdk.com) to find Gmail's compose windows. That library
reports usage to its maker; ehlo ships rules that block those requests, both to the maker's own
addresses and to the address the reports are sent to (`rules/block-inboxsdk.json`), and a test
reads every address the library names (`src/gmail/inboxsdk-hosts.test.ts`).

<details>
<summary><b>What ehlo asks Chrome for, and why</b></summary>

| Permission                                    | Why                                                                                                                |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `storage`                                     | Keeps your addresses, signatures, settings and Resend key in Chrome's own storage for extensions, on your computer |
| `scripting`                                   | Reads one value from Gmail's page, and loads the library that finds Gmail's compose windows                        |
| `declarativeNetRequest`                       | Blocks that library's reports to its maker                                                                         |
| `nativeMessaging`, only if you turn on Agents | Lets the `ehlo` command on your computer hand ehlo drafts for you to approve                                       |
| `mail.google.com`                             | Gmail itself, where ehlo adds the From control and reads the message you are about to send                         |
| `mail-attachment.googleusercontent.com`       | Where Gmail keeps attachments. ehlo fetches yours to put them in the message                                       |
| `api.resend.com`                              | Resend, which is handed the message together with your key                                                         |

</details>

The [privacy page](https://ehlo.orchurate.com/privacy/) says the same at length.

## Questions

<details>
<summary><b>Does this affect receiving mail?</b></summary>

No. Mail to your address keeps reaching Gmail through whatever forwards it there today, such as
your registrar's email forwarding, Cloudflare Email Routing or ImprovMX. ehlo only sends. If
mail to your address does not reach Gmail yet, set that up first: without it you could send and
never see the replies.

</details>

<details>
<summary><b>Why Resend, and what does it cost?</b></summary>

Sending mail for a domain needs a service that receivers trust, with the domain's DNS records
pointing at it. Resend is one, and it has a free plan; its [pricing page](https://resend.com/pricing)
has the current limits. The account and the key are yours, and this project never sees either.
The code keeps providers behind one interface (`src/providers/`), so another could be added.

</details>

<details>
<summary><b>Where are the messages I send?</b></summary>

Gmail's Sent folder only holds what Gmail sent. So ehlo adds a hidden recipient to each message:
your own Gmail address with `+ehlo` in it, such as `you+ehlo@gmail.com`. Gmail delivers that
copy to you, and a filter you import once files the copies under "Sent with ehlo", out of your
inbox. You can turn the copy off.

</details>

<details>
<summary><b>What if something cannot be read or sent?</b></summary>

ehlo does not send, and it does not fall back to your Gmail address by itself. It tells you
what failed. Sending from Gmail instead is always a button you press.

</details>

<details>
<summary><b>Is the zip really built from this source?</b></summary>

Anyone can check: build the tagged commit with `npm ci && npm run package` and compare the
files with the zip of that release. Releases are made by a workflow in this repository
(`.github/workflows/release.yml`) from a version tag.

</details>

## How it works

A content script on `mail.google.com` adds the From control. When you press Send with your own
address selected, it stops Gmail's send, reads the draft from the page, and hands it to the
extension's service worker. The service worker downloads the attachments from Gmail with your
session, assembles the message, and posts it to Resend with your key.

`src/gmail/` is the only code that touches Gmail's page. It is covered by unit tests with a
fake page. For real Gmail there is a [manual checklist](docs/manual-test.md).

An agent's batch takes another way in. The `ehlo` command writes drafts to `~/.ehlo`, and hands
them to the service worker through a small program that Chrome starts (native messaging). The
service worker checks them again, opens the review page, and after your approval sends them with
the same code as any other message. Only the review page can approve: a script in Gmail's page
or the command cannot. The one way past it is the switch for sending without review, and only
ehlo's options can turn that on.

## Development

```sh
npm install
npm run check        # typecheck, lint, format check, tests
npm run build        # the unpacked extension, in dist/
npm run package      # ehlo-<version>.zip
npm run build:cli    # the ehlo command, in dist-cli/
npm run site:serve   # the website, built and served at http://localhost:4173/
```

Load `dist/` at `chrome://extensions` with Developer mode on.

| Where                          | What                                                                                                                           |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `src/`                         | The extension: Gmail page code, sending, settings, options and popup                                                           |
| `cli/`                         | The `ehlo` command, published on npm as `ehlo-cli`. It shares `src/batch/` with the extension                                  |
| `site/`                        | The website at [ehlo.orchurate.com](https://ehlo.orchurate.com). Its demo and its domain check import the extension's own code |
| `store/`                       | The pictures for the Chrome Web Store listing and this page, drawn from the same code                                          |
| `docs/`                        | The [setup guide](docs/setup.md), the [manual checklist](docs/manual-test.md), [how to release](docs/release.md)               |
| [`CHANGELOG.md`](CHANGELOG.md) | What changed in each version                                                                                                   |

Found a bug, or Gmail changed something? [Open an issue](https://github.com/momentmaker/ehlo/issues).
For anything that touches security, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
