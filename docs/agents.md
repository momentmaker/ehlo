# Letting an agent write your mail

You can let an AI agent, or a script of your own, draft mail for you. It writes the messages
with a small command called `ehlo`. You read them on a page in your browser, change or skip any
of them, and press Send once. ehlo then sends them one at a time, from your own address, with
your signature, and keeps the copies in Gmail as always.

For example: you want to tell fifteen people about something you made, and each of them should
get a message written for them.

The agent never holds your Resend key, and it cannot read your mail.

## Before you start: who you may write to

ehlo sends through your own Resend account, and Resend's
[acceptable use policy](https://resend.com/legal/acceptable-use) is strict. It forbids
"unsolicited messages of any kind, including cold outreach", and says that recipients must have
"explicitly opted in to receive communications from you". That is stricter than the law in some
places. Resend can close an account that breaks it, and it also watches two numbers: fewer than
4% of your messages may bounce, and fewer than 0.08% may be reported as spam. With so few
messages, a single wrong address can put you over.

So this is for people who expect to hear from you. ehlo reminds you where you turn it on and
again where you press Send. It does not check who your recipients are, and the decision and the
risk are yours.

## 1. Install the command

You need ehlo in Chrome with an address that already works, macOS or Linux, and
[Node](https://nodejs.org) 20 or newer.

```sh
npm install -g ehlo-cli
ehlo setup
```

The package is called `ehlo-cli`, and the command it installs is `ehlo`. The npm package called
`ehlo` is somebody else's.

`ehlo setup` writes one small file that tells Chrome which program the ehlo extension may start.

## 2. Turn agents on

1. Open ehlo's options and find **Agents**.
2. Press **Turn on**. Chrome asks whether ehlo may communicate with cooperating native
   applications. That is the `ehlo` command.
3. Choose the addresses the command may write from, the pause between two messages, and how
   many recipients a day it may use. Press **Save**.

When the card says "command connected", you are done. Gmail does not have to be open. Chrome
does.

## 3. Hand it to your agent

Tell an agent that can run commands:

```text
Run "ehlo guide" and follow it. Then draft a message to each of these
people about my new project: (names, addresses, and what each of them
should know)
```

`ehlo guide` prints the rules written for agents: write only to the people you named, leave
nothing to fill in, and ask you for review. The same text is at
<https://ehlo.orchurate.com/agents.txt>.

An assistant that uses MCP can have the same commands as tools. In Claude Code:

```sh
claude mcp add ehlo -- ehlo mcp
```

In other programs, add a server with the command `ehlo` and the argument `mcp`. If the program
does not find it, give the whole path, which `which ehlo` prints.

You can also do it by hand. Each message is a file:

```text
---
from: you@yourdomain.com
to: Grace Hopper <grace@example.org>
subject: Something I have been building
---

Hi Grace, ...
```

```sh
ehlo batch new "my new project"
ehlo batch add my-new-project grace.md ada.md
ehlo batch check my-new-project
ehlo batch review my-new-project
```

`ehlo --help` lists every command.

## The review page

It opens by itself when an agent asks for review.

- Every message is shown as it will arrive, with your signature. Below it, ehlo writes out where
  each link really goes.
- **Edit** changes a message and **Skip** leaves it out. Up and Down move through the list.
- **Send** can be pressed once every message has been on screen. What goes out is exactly what
  you read: if the agent changes a message in the meantime, you have to look at it again. What
  you changed or skipped yourself stays as you left it.

After you press Send the same page counts down and shows what became of each message. **Stop** is
there the whole time, and `ehlo batch stop` does the same. After a stop, only you can go on,
from that page.

## How they are sent

- **One at a time**, after a countdown of at least ten seconds, with a pause between them.
  The pause is 30 seconds unless you choose another, from 5 seconds to an hour.
- **Up to your own daily limit**, 80 recipients unless you choose another. The copy ehlo keeps
  in your Gmail counts as a recipient too, so fifteen messages count as thirty. Resend's free
  plan allows 100 a day for everything you send, including the mail you write yourself.
- **The first failure pauses the rest.** You choose whether to try again or skip that message.
- **Never twice.** If Resend gives no answer, ehlo says that the message may have been sent. It
  tries again only while Resend would recognize the message, which is one day.
- **If Chrome closes or the computer sleeps for long,** the batch is paused and waits for you.

"Sent" means that Resend accepted the message. ehlo cannot see whether it bounced later:
Resend's dashboard shows that, under Emails.

`ehlo batch test` sends every message of a batch to your own Gmail address and to nobody else,
if you would like to see them in your mailbox first.

## Sending without review

There is a switch in the options, **Sending without review**, that lets `ehlo batch send` send
one batch without the review page. It is off unless you turn it on, the command cannot turn it
on, and it turns itself off after one batch or one hour. ehlo's icon says ON in the meantime.

While it is on, anything that can run a command on this computer can send mail as you. An agent
can then approve its own work. The countdown and Stop are still there.

## What the command can and cannot do

| It can                                                            | It cannot                                                     |
| ----------------------------------------------------------------- | ------------------------------------------------------------- |
| See the addresses you chose for it, and what is left of the limit | See your Resend key or your signatures                        |
| Hand over a batch and ask for review                              | Approve a batch, or go on with one that is paused             |
| Ask what became of its own batches, and stop them                 | Read anything in Gmail, or see the messages you send yourself |
| Send test messages to your own Gmail address                      | Turn on sending without review                                |

An agent gives its own name, and ehlo shows it on the review page and in the list of batches.
Take it as a label: nothing proves it.

In this version there is no Cc or Bcc, no attachment, no reply inside a conversation, and at
most three people on one message.

## What is kept, and where

The drafts are files in the folder `.ehlo` in your home folder, readable only by you. They stay
until you delete them. The extension keeps a batch until it is over, or for seven days if you do
not answer. After that it keeps who the last 50 batches went to, the subjects, and what became
of each message, but not the text.

The command and the extension talk to each other on your computer. Nothing about it goes to the
ehlo project, and the messages you approve go to Resend like any other.

## Turning it off

Press **Turn off** under Agents in the options. The connection is closed and ehlo gives
Chrome's permission back. Chrome remembers that you allowed it: its page for ehlo keeps listing
the permission, and it does not ask again when you turn Agents on later. To remove the command as
well:

```sh
ehlo setup --remove
npm uninstall -g ehlo-cli
```

## When an agent cannot get through

| What you see                               | What to do                                                                                                                                   |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| "Cannot reach ehlo"                        | Start Chrome, and check that Agents are on in ehlo's options                                                                                 |
| The card says "waiting for the command"    | Run `ehlo setup`. If you updated Node with a version manager since then, run it again                                                        |
| "set up for another copy of ehlo"          | You use a copy that is not from the Chrome Web Store. Run the `ehlo setup` command the card shows, with its ID                               |
| The card says "starting"                   | Leave the page open for a minute. Chrome has to start ehlo again with the new permission. If it takes longer, close Chrome and open it again |
| "not an address the command may send from" | Tick the address under Agents and press **Save**                                                                                             |
| "The Chrome profile that has this batch …" | Open the Chrome profile where you reviewed it. A batch stays with one profile, so it cannot be sent twice                                    |
| "This batch was already sent"              | Start a new batch for new messages                                                                                                           |
