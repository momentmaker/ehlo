# ehlo for agents: plan

Spec: `docs/superpowers/specs/2026-12-27-ehlo-agents-design.md`
Branch: `agents`
Status: released as 1.1.0 on 2026-12-28, on npm and on GitHub. The Chrome Web Store has the upload
and waits for the reason for `nativeMessaging`. Before that, items 95 to 102 of
`docs/manual-test.md` were run in a throwaway Chrome, and the owner reviewed a batch that an agent
had drafted, in their own Brave: both messages that were sent arrived. Items 1 to 94 were not run
for this version, whose script inside Gmail is the same as in 1.0.1. What is left to try with a
real Gmail account is under "Needs the owner".

Each task starts with its failing tests and ends in a commit that passes `npm run check`.
Nothing is published until all three parts are done, and nothing is released, published or
merged without its own OK.

## Part 1: review in the browser

- [x] **1. Drafts and checks** (`src/batch/`, pure). Read a draft file, render its Markdown with
      HTML escaped, run the checks, count recipients against the day's limit.
      Tests: every refusal in spec section 5, a Markdown link that is not a placeholder,
      `javascript:` links, a script tag in a body, a batch that just fits the day and one that
      just does not.
- [x] **2. The queue** (`src/background/batch-runner.ts`). Countdown, the person's own pause between
      messages, stop, pause on
      failure, the log, the daily count.
      Tests: a worker that dies before, during and after a request never sends twice; an
      unknown outcome older than 24 hours is not retried; stop during the countdown sends
      nothing; an old revision cannot be approved.
- [x] **3. The channel** (`cli/host`, `src/background/agent-port.ts`). Framing, socket, setup,
      optional permission, closing the connection when the permission or the feature goes.
      Tests: split and joined frames, a message over 1 MB, two Chrome profiles at once, a
      stale socket, a Gmail-page script trying to approve.
      Pressing Allow in Chrome's real dialog showed that the running worker does not connect.
      The options page waits for Chrome to restart the worker, which takes 30 to 40 seconds, and
      then connects. Brave had not stopped its idle worker after 68 seconds, so the card also has
      a **Restart ehlo** button.
- [x] **4. The command** (`cli/`). The commands of spec section 5 except `send`, with `--json`,
      built into one file by the existing esbuild setup.
- [x] **5. The review page** (`src/review/`), in ehlo's own look, light and dark, by keyboard
      and by screen reader.
- [x] **6. Options and toolbar panel.** Turn it on, choose the addresses, the pause and the daily
      limit, see the log.
- [x] **7. End to end** in Chrome for Testing with a stand-in for Resend: command, review,
      edit, skip, approve, send, status. Then `/code-review`, and fix what it finds.

## Part 2: the terminal switch and MCP

- [x] **8. The switch** and `ehlo batch send`: one batch or one hour, on the icon, refused by
      the extension and not only by the command when it is off.
- [x] **9. `ehlo mcp`:** the same operations as tools. Read the current MCP documentation
      before choosing between its SDK and a small server of our own. Chosen: our own, four
      methods, tried with the official clients of both generations. The SDK would have brought
      two libraries into a command that has none.

## Part 3: words

- [x] **10.** `docs/agents.md` and its page on the site, `ehlo guide`, `llms.txt`, README,
      `SECURITY.md`, the privacy page and its date, `site/permissions.ts` (the site does not
      build without a sentence for the new permission), the store's purpose statement and
      permission table, `docs/manual-test.md`, the changelog.

## Needs the owner

- The parts of items 95, 97 and 101 that need a real Gmail account: sending from Gmail after the
  update and during a batch, the copies under **Sent with ehlo**, and a reply joining its
  conversation.
- An npm account for `ehlo-cli`, and an OK each for the merge, the npm publish and the store
  release.

## Timing

Gmail's cutoff falls while this is on its branch. The store release waits until the released
version has passed the manual checklist after the cutoff, so that an urgent fix is never
stuck behind a store review of this.

## What the review changed

The review found 18 things, and a second one, of the fixes, found 6 more. All are fixed. The
ones worth remembering:

- `marked` hands text over unescaped after a tag such as `<kbd>`, so escaping its `html` tokens
  is not enough. The text renderer escapes too, and a test looks at every element that comes out.
- Handing a batch over again keeps what the person changed or skipped, unless the agent wrote
  something new there.
- A message that may have arrived is never called unsent, whatever a later try says.
- What waits for the person is limited to 3 MB and the log to 1 MB, because a full store would
  also break mail that is sent from Gmail.
- A decision to skip somebody is about the person. It holds when the agent writes other words or
  gives the draft another name.
- The log is also what keeps a batch from being taken twice, so what it lets go of is still
  known by its ID.
