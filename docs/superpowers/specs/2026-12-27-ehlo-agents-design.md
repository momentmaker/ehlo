# ehlo for agents: design

Date: 2026-12-27
Status: approved by the owner on 2026-12-28, with the change to caps in section 2
Issue: [#3](https://github.com/momentmaker/ehlo/issues/3)

## 1. Purpose

An `ehlo` command that an AI agent or a script uses to write mail through ehlo. The agent
drafts a batch, the person reads and approves it in the browser, and ehlo sends it from their
own address, with their signature, one message at a time. The agent never holds a key and
never reads the inbox.

What the issue decided stands: a batch is what gets approved, review in the browser is the
default, sending from the terminal is a switch that only the browser can turn on, and the
command is write-only.

## 2. Decided by the owner on 2026-12-28

| # | Question | Decision |
| --- | --- | --- |
| 1 | Resend's policy (section 3) forbids unsolicited mail "of any kind, including cold outreach", and asks that recipients "have explicitly opted in" | Build batches. Tell people the rule and what it can cost them, where they turn the feature on and where they press Send, and leave the decision to them. No cap on the size of a batch. Messages go out one at a time with a pause between them that the person sets |
| 2 | Named grants per agent | One grant for the command, with the addresses it may use. An agent gives its name, which is shown and logged as a label. Anything that can run your shell can read any agent's token, so separate grants would look like a protection they are not |
| 3 | Order | Review in the browser first, then the terminal switch and MCP. Nothing is published until all of it is done |
| 4 | Where the command is published | npm, as `ehlo-cli`, installing the command `ehlo`. The npm name `ehlo` belongs to someone else, so no document may ever say `npx ehlo` |

## 3. The open questions, answered

Checked on 2026-12-27 against current documentation, and with a throwaway extension in an
isolated Chrome for Testing profile.

| Question | Answer | How it is known |
| --- | --- | --- |
| How the command reaches the extension | Native messaging. Chrome starts a small host program, the command talks to it over a private socket | Spike: terminal to extension and back in 2 to 5 ms, opening a tab in 16 to 20 ms |
| A new prompt for everyone who has ehlo? | No. `nativeMessaging` can be an optional permission, asked for when the person turns the feature on. Chrome does not disable an extension whose update adds only optional permissions | Chrome's permissions documentation. Spike: without the grant `connectNative` does not exist, and asking raises Chrome's dialog |
| Does Gmail have to be open? | No. Chrome does | Spike: no Gmail tab. The worker stayed up through 100 idle seconds with the connection open |
| Does turning it off cut the connection? | Not by itself. After the permission was removed the open connection kept answering, so ehlo must close it | Spike |
| Resend's rules | See below | Acceptable Use Policy, last updated 2026-12-09, and the quota page |
| Store's single purpose | It fits, as my reading and not a ruling: one narrow subject, sending from your own address, with an optional permission. The purpose statement needs a sentence | Store quality guidelines and their FAQ |
| The cheaper first step, Gmail compose links | Not taken. Fifteen people would mean fifteen tabs and fifteen sends, which is what a batch replaces. Not tested | |

What Resend's documents mean for the design:

- **Every recipient counts, and the copy kept in Gmail is one.** Fifteen messages use 30 of
  the free plan's 100 a day, and a test of all fifteen uses 15 more.
- **Bounces cannot stop a batch.** A key with "Sending access" cannot read what became of a
  message, and ehlo has no server to be told. "Stop on the first failure" therefore means a
  refusal or an error at the moment of sending. The guide says so.
- **A repeat is only recognized for 24 hours.** After that, a message whose outcome is
  unknown is never retried by ehlo. The person decides.
- **Above 4% bounces or 0.08% complaints an account may be shut down.** With so few messages,
  one wrong address in 25 reaches 4%. This is the reason for `test` and `check`.

A running worker cannot connect in the same moment the person presses Allow. The options page
watches, without waking it, until the browser has stopped the worker, and connects then. Chrome
stops it after 30 idle seconds. Brave 158 had not after 68, so a button restarts ehlo at once.
Seen on 2026-12-28 with the real dialog.

## 4. How it fits together

```
agent ── ehlo (command) ── socket in ~/.ehlo/run ── ehlo host ── native messaging ── extension
                │                                   (started by Chrome)                  │
        ~/.ehlo/batches/<name>/*.md                                    review page, queue, Resend
```

- **Drafts are files** in `~/.ehlo/batches/<name>/`, one per message, so an agent can write
  them and a person can edit or diff them.
- **The browser takes a copy when review is asked for.** What is approved is the copy on
  screen. Files that change later change nothing until review is asked for again, which makes
  a new revision and voids an approval of the old one.
- **The extension does the deciding:** it validates again, holds the key, the limits, the
  queue and the log. The command is a convenience and is never trusted.
- `src/batch/` holds the pure parts both sides use: reading a draft, rendering, checks, limits.
- The text of a batch leaves the browser's storage when the batch ends, or after seven days
  unsent. The log keeps who made it, recipients, subjects, outcomes and times for the last 50.

## 5. The command

As sketched in the issue, plus what setup needs:

```
ehlo setup                    # connects the command to Chrome, once
ehlo addresses                # the addresses it may write from
ehlo batch new "project announcement" --as Claude
ehlo batch add <batch> grace.md
ehlo batch check | test | review | status | stop | send <batch>
ehlo guide                    # the rules, written for an agent
```

Every command takes `--json` and has a meaningful exit code. macOS and Linux first: Windows
registers host programs differently, and there is none here to test on.

A draft has `from`, `to` (at most three) and `subject`, then the message in simple Markdown:
paragraphs, emphasis, lists, links. HTML in a draft is shown as the text it is. An unknown
field is an error, so a misspelled one is never dropped in silence.

`check` refuses: a placeholder left in (`[NAME]`, `{{name}}`, `TODO`), the same person twice,
an address that does not parse, a From that is not allowed, an empty subject or body, a batch
that does not fit in what is left of the day's limit. It warns when messages are nearly identical, because that is bulk mail.
`review` and `send` run it first, so a person is never handed an agent's cleanup.

`test` sends each message to the person's own Gmail address and nowhere else.

## 6. The review page

A page of the extension that opens by itself when an agent asks for review.

- One message at a time as it will arrive, with From, color, signature, and every link's real
  destination written out. A list of all of them at the side, with what has been read.
- Edit, skip, and one button that counts: "Send 14 messages". It stays off until every
  message that is not skipped has been on screen.
- One line above it: "Resend's rules allow mail only to people who agreed to hear from you, and
  it can close an account that breaks them. Whether these messages fit is yours to judge."
- After approval the same page is the progress view: a countdown of at least ten seconds,
  then one message at a time with the person's own pause between them, and Stop always in
  reach.

## 7. Rules

- **A pause between messages,** 30 seconds unless the person chooses another, from 5 seconds
  to an hour.
- **A daily limit the person sets,** 80 recipients a UTC day to begin with, counting batches,
  tests and copies. That leaves 20 of the free plan's 100 for ordinary mail. It is there so an
  agent's mistake cannot use up the day, and it can be raised in the options.
- **First failure pauses the rest.** Continue is a button.
- **Never twice.** The key is made from the batch and the message, and is written down before
  the request. Changed text under the same key is refused by Resend, not sent again.
- **A browser that closes mid-batch pauses it.** Nothing resumes without a press.
- **The terminal switch** is off by default, turns itself off after one batch or one hour,
  shows on the toolbar icon while it is on, and says: "While this is on, anything that can
  run a command on this computer can send mail as you."

## 8. Safety

- Only ehlo's own review page can approve and only its options page can turn anything on. The
  background worker checks the sender's origin for these requests. Today it accepts any
  request from the extension, and that includes the script that runs inside Gmail's page.
- The host accepts only ehlo's extension ID. The socket is readable by the person alone, and
  there is no network port.
- The command can learn which addresses it may use and what became of its own batches. Never
  a key, a signature, another batch, or anything in Gmail.
- Drafts are rendered by ehlo with HTML escaped and shown in a sandboxed frame.

## 9. Not in this version

What the issue rules out (reading mail, scheduling, attachments), and Windows, Cc and Bcc,
replies, and per-agent tokens.
