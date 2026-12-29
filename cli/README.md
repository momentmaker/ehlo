# ehlo-cli

The `ehlo` command lets an AI agent or a script write mail through
[ehlo](https://ehlo.orchurate.com), the Chrome extension that sends from your own address in
Gmail. The agent drafts, you read and approve in the browser, and ehlo sends one message at a
time from your own address, with your signature.

The agent never holds a key, and it cannot read your mail.

```sh
npm install -g ehlo-cli
ehlo setup
```

Then turn on **Agents** in ehlo's options. That needs ehlo 1.1.0 or newer. The guide is at
<https://ehlo.orchurate.com/guide/agents/>.

Resend's rules allow mail only to people who agreed to hear from you, and it can close an account
that breaks them. Whether your messages fit is yours to judge.

```sh
ehlo batch new "project news" --as Claude
ehlo batch add project-news grace.md ada.md
ehlo batch check project-news
ehlo batch review project-news
```

A draft is a plain file:

```text
---
from: you@yourdomain.com
to: Grace Hopper <grace@example.org>
subject: Something I have been building
---

Hi Grace, ...
```

`ehlo guide` prints the rules for an agent, and `ehlo mcp` runs the same commands as an MCP
server.

Works on macOS and Linux, with Node 20 or newer. The npm package called `ehlo`, without `-cli`,
is somebody else's.

Source: <https://github.com/momentmaker/ehlo>. License: MIT.
