# Security

ehlo reads the message you are about to send and holds a key to your mail service, so reports
about its security are taken seriously.

## Reporting a problem

Please do not open a public issue for something that could put people's mail or keys at risk.
Use GitHub's private reporting instead: on this repository, open the **Security** tab and choose
**Report a vulnerability**. You will get an answer there.

Useful to include: the version of ehlo, what you did, what happened, and what you expected.
Never include a real Resend key or a real message.

## What is in scope

- Anything that lets a web page, including Gmail's own, read the Resend key.
- Anything that sends a message somewhere other than Resend, or sends it from another address
  than the one shown in From.
- Anything that lets content from a message or a signature run as script in ehlo's pages.
- Anything that leaves the browser beyond what the README lists.

## Supported versions

The latest release. ehlo has no server, so there is nothing else to patch.
