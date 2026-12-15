# Changelog

What changed in each version of ehlo, newest first. The release workflow takes a version's
section from this file as the notes of its GitHub release.

## [Unreleased]

## [1.0.1] - 2026-12-15

- **The address InboxSDK reports usage to is now blocked by name.** Its reports were already
  stopped, because they need a token from an address ehlo blocks. A second rule now blocks
  the destination itself, so the promise no longer rests on how the library happens to work.

## [1.0.0] - 2026-12-14

The first release.

- **One From control in Gmail's compose window.** It lists your Gmail address, your own
  addresses, and any address Gmail itself can still send as, and says how each is sent.
- **Sending through your own Resend account.** No server of this project, no Google sign-in.
  Your key stays in your browser and is never given to Gmail's page.
- **A few seconds to cancel every send,** with the Cancel button or the Escape key.
- **A copy of everything you send,** to your own Gmail address, with a filter that files the
  copies under "Sent with ehlo".
- **A signature per address,** put in place of Gmail's when you choose that address.
- **A check of your domain's mail records:** DKIM, SPF and DMARC, with advice for each gap.
- **A color per address, several Gmail accounts, several domains.**
- **It fails loudly.** If ehlo cannot read something it does not send and does not fall back
  to your Gmail address. It says what failed.

Setup guide: <https://ehlo.orchurate.com/guide/>
