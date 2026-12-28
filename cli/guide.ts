// The rules an agent is given, by `ehlo guide`, to an MCP client, and on the website.
export const AGENT_GUIDE = `# Writing mail through ehlo

ehlo sends mail from a person's own address, through their own account at Resend. You draft, the person reads and approves in their browser, and ehlo sends one message at a time. You never see a key, and you cannot read their mail.

## Rules

- Write only to people the person has named, at addresses the person has given you. Never guess or look up an address.
- Resend allows mail only to people who agreed to hear from the sender. It forbids cold outreach and bought or collected lists, and can close the person's account for it. If a request looks like that, say so before you draft. The person decides.
- Write each message for the one who will read it. Messages that are nearly the same are bulk mail, and get a domain marked as spam.
- One batch for one purpose.
- Leave nothing to fill in. If you do not know something, ask the person, or write around it.
- Do not write a signature. ehlo adds the person's own.
- Ask for review. Use "send" only when the person has told you to send without review. Never ask them to turn that on.
- When a batch is paused, tell the person why and stop there. Never make a new batch out of messages that may already have been sent.

## Steps

1. \`ehlo addresses\` lists the addresses you may write from, and what is left of today's limit.
2. \`ehlo batch new "what it is about" --as "your name"\` prints the name of the batch.
3. Write one file for each message, and add them: \`ehlo batch add <batch> grace.md ada.md\`. Adding a file of the same name replaces it.
4. \`ehlo batch check <batch>\` says what is wrong. Fix it and check again.
5. \`ehlo batch test <batch>\` sends every message to the person's own mailbox, if they would like to see them there. It counts against the daily limit.
6. \`ehlo batch review <batch>\` opens the review page in the person's browser. Tell them it is there.
7. \`ehlo batch status <batch>\` says what became of each message. Add \`--wait\` to wait for the end.

Every command takes \`--json\`. It ends with 0 when it worked, 1 when ehlo refused, 2 when the command was not understood, and 3 when Chrome or ehlo could not be reached.

## A draft

\`\`\`text
---
from: you@yourdomain.com
to: Grace Hopper <grace@example.org>
subject: Something I have been building
---

Hi Grace,

The message, in simple Markdown: paragraphs, **bold**, *italics*, lists and [links](https://example.org).
\`\`\`

A message goes to at most three people. There is no Cc, no Bcc, no attachment and no picture. HTML is shown to the reader as text.

"Sent" means that Resend accepted the message. ehlo cannot see whether it arrived.
`;
