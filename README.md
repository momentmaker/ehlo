# ehlo

Send from your own domain in Gmail, through your own Resend account.

In January 2027 Gmail removes "Send mail as" for addresses that Google does not host. ehlo is a
Chrome extension that puts it back: you pick your address in a From row in Gmail's compose
window, and ehlo sends the message through your own [Resend](https://resend.com) account.

- No server run by this project.
- No Google sign-in.
- Your Resend key stays in your browser.

**Website:** <https://ehlo.orchurate.com>

**Setup guide:** <https://ehlo.orchurate.com/guide/> (its source is [docs/setup.md](docs/setup.md))

## How it works

A content script on `mail.google.com` adds the From row. When you press Send with your own
address selected, it stops Gmail's send, reads the draft from the page, and hands it to the
extension's service worker. The service worker downloads the attachments from Gmail with your
session, assembles the message, and posts it to Resend with your key. Your Gmail address with `+ehlo` in it is added as a hidden recipient, so you keep a copy that a Gmail filter can file away. Each address can have its own signature, which takes the place of Gmail's while that address is selected.

If ehlo cannot read something, it does not send and it does not fall back to your Gmail
address. It tells you what failed. Sending from Gmail instead is always a button you press.

## What leaves your browser

- The message, to `api.resend.com`, using your key.
- Your domain name, to Google's public DNS service, only when you press **Check domain** in
  the options. No address, key or message goes with it.
- Nothing else. ehlo uses [InboxSDK](https://www.inboxsdk.com) to find Gmail's compose windows.
  That library reports usage to its maker; ehlo ships a rule that blocks those requests
  (`rules/block-inboxsdk.json`).

Permissions: `storage` for your settings, `scripting` to read one value from Gmail's page and
to load InboxSDK, `declarativeNetRequest` for the block rule, and access to `mail.google.com`,
`mail-attachment.googleusercontent.com` and `api.resend.com`.

## Development

```
npm install
npm run check      # typecheck, lint, format check, tests
npm run build      # unpacked extension in dist/
npm run package    # ehlo-<version>.zip
npm run site       # the website, in dist-site/
npm run site:serve # build it and serve it at http://localhost:4173/
```

Load `dist/` at `chrome://extensions` with Developer mode on.

`src/gmail/` is the only code that touches Gmail's page. It is covered by unit tests with a
fake page and by [docs/manual-test.md](docs/manual-test.md), which is run against real Gmail
before each release. The design is in `docs/superpowers/specs/2026-12-11-ehlo-design.md`.

`site/` is the website. Its pages are made by pure functions that import the extension's own
code wherever they show the extension, and `.github/workflows/site.yml` builds and deploys
them to GitHub Pages on every push to `main`.

## License

MIT
