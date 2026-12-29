# Manual test checklist

Run this against a real Gmail account before each release, and again after Gmail removes
third-party "Send mail as" in January 2027. `src/gmail/` reads Gmail's page, and only a real
Gmail page can show that it still reads it correctly.

## Before you start

- `npm run build`, then load `dist/` at `chrome://extensions` (Load unpacked) and reload Gmail.
- In ehlo's options: one custom address for this Gmail account with its Resend key, undo set
  to 5 seconds (under Settings), blind copy on.
- If you can, a Gmail account that still has the same address under Gmail's own "Send mail
  as". Items 37 to 44 need it; the others do not.
- A second mailbox at another provider that you can read. Below it is called "the outside
  mailbox".

Tick each line only when you saw the expected result yourself.

## Sending

1. **New message.** Compose, From = custom address, To = the outside mailbox, a subject and a
   line of text, Send.
   Expected: countdown, the window closes, the message arrives from the custom address with
   your display name. The blind copy arrives in Gmail.
2. **Keyboard send.** Same, but send with Ctrl+Enter (Cmd+Enter on a Mac).
   Expected: same as 1.
3. **Reply with the quote collapsed.** From the outside mailbox, write to the custom address.
   In Gmail, reply without expanding the "…".
   Expected: From is preselected to the custom address. The reply arrives in the outside
   mailbox inside the same conversation, with the earlier message quoted once.
4. **Reply with the quote expanded.** Reply again, click "…" first, type between the quoted
   lines.
   Expected: the quote, with your edits, appears once.
5. **Forward with an attachment.** Forward a received message that has an attachment.
   Expected: the forwarded text and the attachment arrive, and the attachment opens.
6. **Pasted picture.** Paste a screenshot into a new message.
   Expected: the picture shows in the received message, not as an attachment-only file and not
   as a broken image.
7. **Picture in quoted text.** Reply to a message whose body contains a picture, once collapsed
   and once expanded.
   Expected: the picture shows in the quoted part of the received reply. View the received
   message's source: it contains no `mail.google.com` address.
8. **Large attachment.** Attach a file of about 20 MB and send.
   Expected: it arrives. If the compose window instead shows "Could not reach Resend" after
   about 30 seconds, note the file size and connection: that is open item 12 in the spec.
9. **Send and Archive.** If the button is enabled in your Gmail, use it on a reply with the
   custom address.
   Expected: ehlo sends it. Nothing leaves from the Gmail address.

## Refusals

10. **Attachment still uploading.** Attach a large file and press Send before the upload ends.
    Expected: "Wait for attachments to finish uploading, then send again." Nothing is sent.
11. **Address still being typed.** Click into To, type an address, do not press Enter or Tab,
    press Ctrl+Enter.
    Expected: a message that the address is still being typed. Nothing is sent. Press Send
    again: it sends, to that address. Repeat with only part of a contact's name typed:
    again nothing may leave without that recipient.
12. **No To recipient.** Put the only recipient in Bcc.
    Expected: "Add at least one recipient in To."
13. **Undo.** Press Send, then Cancel during the countdown.
    Expected: back to editing, nothing sent. Send again works.
14. **Typing during the countdown.** Press Send, then try to type in the body.
    Expected: nothing is typed.
15. **Wrong key.** In the options, under Connections, press **Replace key**, type `re_invalid` and press **Save key**. Send.
    Expected: "Resend rejected the API key. Check it in ehlo's options." The draft is intact.
    Put the real key back the same way. Press Send again without reopening the window: it
    sends.
16. **Offline.** Turn the network off in DevTools, send.
    Expected: "Could not reach Resend…" with Retry. Turn the network on, press Retry: exactly
    one message arrives.
17. **Schedule send, custom address.** From = custom address, open the arrow next to Send,
    choose Schedule send.
    Expected: the date picker does not open, and a message says Schedule send is not supported
    for custom addresses.
18. **Schedule send, Gmail address.** From = Gmail address, schedule a message.
    Expected: Gmail schedules it as usual. Delete it from Scheduled afterward.

## From and fail closed

19. **Gmail address untouched.** New message, From = Gmail address, Send.
    Expected: Gmail sends it itself. It appears in Gmail's Sent folder.
20. **Wrong-From warning.** Reply to a message that was sent to the custom address, change From
    to the Gmail address, Send.
    Expected: "This conversation was sent to … Send from Gmail anyway?" Cancel keeps the
    draft. "Send from Gmail" sends from Gmail.
21. **Send through Gmail instead.** Trigger 11, then press the "Send through Gmail as …
    instead" button.
    Expected: Gmail sends it, from the address the button names. Then, in a new message with the custom address, Send goes
    through ehlo again.
22. **Inline reply.** In an inline reply, look at the From row, then trigger 12 to see an
    error, then send to see the countdown.
    Expected: the From row is aligned with Gmail's own recipient rows, the error appears
    inside the reply box, and the countdown covers the reply box and nothing else. If the
    From row sits low, adjust `.ehlo-from` in `src/gmail/content.css` in DevTools until it
    lines up, copy the rule back into the file, and rebuild.
23. **Second Gmail account.** In a second signed-in account with no addresses configured, open
    a compose window.
    Expected: no From row, and sending works as plain Gmail. Add an address for that account
    in the options, reopen compose: the From control lists that account's Gmail address, its
    ehlo address, and no address belonging to the first account.
24. **Popped-out compose.** Shift-click Compose to open it in its own window.
    Expected: either the From row appears and sending works, or within about ten seconds a
    notice says ehlo is not active. A window with neither is a failure.
25. **Extension reloaded under the page.** With Gmail open, press the reload arrow for ehlo at
    `chrome://extensions`, then press Send with a custom address in an already open window.
    Expected: a notice asking to reload the Gmail tab, with a **Reload tab** button. Nothing leaves from the Gmail
    address.
26. **Leaving mid-send.** Press Send, and during the countdown try to close the tab.
    Expected: the browser asks whether to leave.

## Privacy

27. **InboxSDK reporting.** Open DevTools → Network on the Gmail tab, filter for `inboxsdk`,
    reload Gmail, open a compose window.
    Expected: every request to `inboxsdk.com` is shown as blocked. None has a status code.
    Then filter for `pubsub`, with the type set to All, and leave Gmail open for three minutes:
    no request to `pubsub.googleapis.com` goes through. InboxSDK never gets as far as sending
    one, so also send one yourself. In the Console, with the context "top", run
    `fetch('https://pubsub.googleapis.com/v1/projects/mailfoogae/topics/events:publish', { method: 'POST', body: '{}' })`.
    Expected: it fails, and its row in Network says `(blocked:other)`.
    On a build loaded from a folder, ehlo's card at `chrome://extensions` has an "Errors"
    button. Its entries are InboxSDK saying it could not load `api.inboxsdk.com`, which is the
    block at work. None of them should mention a rule or `block-inboxsdk.json`.
28. **Key out of reach of the page.** In DevTools → Console, switch the context dropdown from
    "top" to ehlo's content script and run `chrome.storage.local.get(null)`.
    Expected: an error about access, not your settings.
29. **Where the message goes.** In the service worker's Network tab (from
    `chrome://extensions`), send a message with an attachment.
    Expected: requests to `mail.google.com`, `mail-attachment.googleusercontent.com` and
    `api.resend.com` only.

## Blind copy

30. **Threading of the copy.** Do 1, then reply from the outside mailbox.
    Expected: the reply appears in Gmail in the same conversation as the blind copy of what
    you sent. Either way, record which, and add the matching sentence to `docs/setup.md` as
    step 4 of `docs/release.md` describes.

## What ehlo tells you

31. **Sent notice.** Send any message with the custom address.
    Expected: next to Gmail's "Draft discarded", ehlo's own "Sent as …" notice for about ten
    seconds.
32. **Leaving during the countdown.** In an inline reply with the custom address, press Send
    and go back to the inbox before the countdown ends.
    Expected: a notice says ehlo did not send the message and that it is in Drafts.
    Nothing arrives. The draft is in Drafts.
33. **From survives a pop-out.** Reply inline, change From to the address that was not
    preselected, then pop the reply out into its own compose window.
    Expected: the From row shows the address you chose. Do the same with a draft you close and
    reopen from Drafts.
34. **From while writing.** With the cursor in the body, check whether the From row is still
    on screen.
    Expected: record what you see. If Gmail hides it together with the recipient rows, the
    chosen address is only visible again when you click the recipients, which is worth a
    follow-up.
35. **Two copies.** Copy `dist/` to a second folder, load it as a second extension, reload
    Gmail.
    Expected: a notice says two copies are installed. There is one From row, and a message
    sent now arrives once. Remove the second copy afterward.
36. **Cc and Bcc.** Send with one address each in To, Cc and Bcc.
    Expected: all three receive it, and the Bcc address is not visible to the others.

## One From control

37. **One row.** Open a compose window in an account that has the address both in Gmail's
    "Send mail as" and in ehlo.
    Expected: a single From row, lined up with To. It shows your Gmail address or your custom
    address, with a colored dot for the custom one.
38. **The list.** Open the control.
    Expected: the Gmail address marked "Gmail", the custom address once, marked
    "ehlo · Resend". Arrow keys move, Enter chooses, Escape closes.
39. **Who sends.** Send one message with the Gmail entry and one with the ehlo entry.
    Expected: the first is in Gmail's Sent folder. The second arrives from the custom address
    and is not in Sent, and its copy arrives in the inbox.
40. **The chip.** Select the ehlo entry.
    Expected: "as <address>" beside the Send button, level with it, not covering any button.
    It disappears when the Gmail entry is selected. Check a compose window, an inline reply,
    and a compose window narrowed as far as it goes.
41. **Nothing moves.** With the chip showing and an error showing (trigger item 12), check the
    bottom of the window.
    Expected: the Send button is fully in view.
42. **Collapsing.** Click into the message body.
    Expected: the address area collapses the way it does in plain Gmail, with no stray
    "Recipients" line beside an open To row.
43. **Reply.** Reply to a message that was sent to the custom address.
    Expected: the ehlo entry is selected without your doing anything.
44. **Fallback keeps your address.** With the ehlo entry selected, trigger item 11.
    Expected: the button reads "Send through Gmail as <custom address> instead". Pressing it
    sends through Gmail from the custom address, not from the Gmail address.
45. **An account without the alias.** Do 37 to 40 in an account where the address exists only
    in ehlo.
    Expected: the same single row. The fallback button names the Gmail address.
46. **A Gmail-only alias.** If the account has an alias ehlo does not have, open the control.
    Expected: it is listed last, marked "Gmail · may end Jan 2027", with "Set up". Choosing it
    sends through Gmail from that alias. "Set up" opens ehlo's options with the address filled
    in. A notice at the bottom of Gmail offers the same, once, and stays away after it is closed with ×.
47. **Two keys.** Add an address on a second domain, choosing **A new Resend key** and pasting
    that domain's key in the same form. Send from each address.
    Expected: both arrive. Delete the second key in Resend and send again from that address:
    Resend's rejection is shown, and the first address still works.
48. **An install from before connections.** Only if you have one: after updating, open the
    options.
    Expected: one connection labeled "Resend", and every address listed as sending through
    it.
49. **Removing an address under an open window.** Select the ehlo address in a compose window.
    In the options, remove that address. Back in the window, press Send.
    Expected: nothing is sent, a message says the address is no longer set up, and From and
    the chip change to what Gmail will use. Only a second Send goes out, through Gmail.
50. **Gmail's From changed behind ehlo.** With a Gmail entry selected, open DevTools, run
    `document.querySelector('.ehlo-compose').classList.remove('ehlo-compose')` to bring Gmail's
    own From row back, and pick a different address there. Press Send.
    Expected: either ehlo's control already follows the change, or the send is stopped with a
    message naming both addresses. Never a send from an address ehlo's control does not show.
51. **Where notices sit.** Send a message through ehlo with a second compose window open.
    Expected: the "Sent as …" notice is at the lower left, not over a Send button.
52. **Caret and drafts.** Open a compose window in an account whose default is an ehlo address
    and close it untouched.
    Expected: the caret starts in To as usual, and no draft is left in Drafts.
53. **Changing a key and a connection.** Under Connections, replace a key. Under **Edit**,
    switch an address to another key with "Send through".
    Expected: both take effect on the next Send, and the address keeps its color and default.
    Each affected card goes back to "not tested yet", because its last test no longer says
    anything.

## ehlo's look

54. **The icon.** Look at the toolbar and at ehlo's card on `chrome://extensions`.
    Expected: the "e" with an orange dot, crisp at both sizes, with no white corners.
55. **The panel on Gmail.** Click the icon on a Gmail tab.
    Expected: that account's addresses, each with its color and a health word. Addresses of
    another Gmail account are not listed.
56. **The panel elsewhere.** Click the icon on any other site.
    Expected: every account's addresses, and no "Sent with ehlo" link.
57. **A tab that lost touch.** With Gmail open, press the reload arrow for ehlo at
    `chrome://extensions` and go back to the Gmail tab without reloading it. Open a compose
    window, then the panel.
    Expected: the compose window says the tab was open before ehlo was updated and asks for a
    reload. A notice at the lower left says the same and has **Reload tab**. The icon shows
    "!" on that tab, and the panel has a **Reload tab** strip. After the reload all four are
    gone.
58. **The badge for an address.** Replace the key with `re_invalid`, press **Send test**, and
    look at the icon on the Gmail tab. Put the real key back and press **Send test** again.
    Expected: "!" appears after the failed test and goes after the passed one. The card says
    what Resend answered.
59. **Before any address.** In a fresh Chrome profile with ehlo loaded, click the icon.
    Expected: one button, "Set up your first address", which opens the options showing a
    single "Add your first address" card with a key field in it.
60. **Notices.** Trigger the alias notice (item 46) and a sent notice (item 31), once with
    Gmail's light theme and once with a dark theme.
    Expected: paper cards at the lower left with an `ehlo` tag and a colored dot, addresses in
    bold, buttons on one line, × to close. Nothing covers a Send button.
61. **The countdown.** Send with the custom address.
    Expected: a paper veil with the address's color dot and a thin line in that color that
    drains over the five seconds. Escape cancels it. With undo set to 0 there is no countdown.
62. **The message line.** Trigger item 12.
    Expected: a paper strip with a red dot inside the compose window, and the Send button
    still fully in view.
63. **Where the copy goes.** Send a message, open its copy in Gmail, and choose **Show
    original**.
    Expected: `Delivered-To:` shows the Gmail address with `+ehlo`.
64. **The filter.** In the options press **Gmail filter ↓**, import the file in Gmail as the
    guide describes, and send another message.
    Expected: the import shows one filter. The new copy skips the inbox, is marked read and
    carries the label `Sent with ehlo`. Record whether Gmail created the label by itself; if
    it did not, add a sentence to `docs/setup.md` telling the reader to create it first.
65. **Sent with ehlo, in the sidebar.** Look under Sent in Gmail's left sidebar and click the
    item.
    Expected: an item named "Sent with ehlo" that opens a list of the copies. If Gmail shows
    no such item, or shows it somewhere odd, record what you see: the other two links (next
    item) must still work.
66. **Sent with ehlo, elsewhere.** Press **View copy** on a sent notice, and **Sent with
    ehlo** in the panel.
    Expected: both open the same list.
67. **Copies switched off.** Turn the blind copy off under Settings, reload Gmail, send a
    message.
    Expected: no sidebar item, no **View copy**, no link in the panel, and the options say the
    blind copy is off. Turn it back on afterwards.
68. **The options page.** Add a second address on another domain, choosing **A new Resend
    key** and pasting its key in the same form. Edit it: change its name and color, make it
    the default. Remove it.
    Expected: the preview line follows what you type. The new color shows in Gmail's From
    list after a new compose window is opened. Removing asks first. Its key stays under
    Connections and can then be removed; a key an address still uses cannot.
69. **Two options tabs.** Open the options twice. In the first, remove a key no address uses.
    In the second, without reloading, add an address that sends through that key.
    Expected: the second tab refuses and says the key is no longer in ehlo.
70. **Dark.** Switch the system to a dark appearance.
    Expected: the options page and the panel turn dark, with readable chips and buttons.
    Notices inside Gmail stay paper.
71. **Reduced motion.** Switch on the system's "reduce motion" setting, then trigger a notice
    and a countdown.
    Expected: the notice appears without sliding, and the countdown line steps instead of
    gliding.

## The domain check and getting started

72. **A healthy domain.** On an address whose domain is verified in Resend and has a DMARC
    record, press **Check domain**.
    Expected: a panel listing DKIM, SPF and DMARC, each "found" (SPF may say "unclear"), with
    the name each was looked for at and when it was checked. The card shows "domain ok".
73. **A gap.** Add an address on a subdomain you have never set up, such as
    `x@nothing.yourdomain.com`, and press **Check domain**.
    Expected: DKIM "missing" with what to add, and DMARC "found" at your main domain. The card
    shows "no DKIM". Reload the options page before removing the address: its result is
    still shown without pressing anything, while the healthy address shows only its chip.
    Remove the address afterward.
74. **No network.** In the options page's DevTools, switch Network to Offline and press
    **Check domain** on an address that was checked before.
    Expected: a line saying ehlo could not reach the DNS service. The earlier result is still
    listed below it, and the chip has not changed.
75. **What is asked, and when.** With DevTools → Network open on the options page, reload the
    page, then press **Check domain**.
    Expected: no request to `dns.google` until the press. After it, only requests to
    `dns.google/resolve`, each carrying a name under your domain and nothing else.
76. **The next step.** Add a new address.
    Expected: its **Send test** button is the dark one. After a test was sent, **Check
    domain** is. After the check, neither.
77. **In the toolbar panel.** With an address showing "no DMARC" or "no DKIM", click ehlo's
    icon on a Gmail tab.
    Expected: that address's chip says the same. The icon shows no "!" for it.
78. **Getting started.** In a fresh Chrome profile with ehlo loaded, open the options.
    Expected: four numbered steps above the form. The two Resend links open Resend's Domains
    and API Keys pages, and the two help links open the guide. After a first address exists,
    adding another with **A new Resend key** shows one line starting "New domain?".

## Signatures

79. **Write one.** On an address's card press **Add signature**. Type a name, make a word bold,
    add a link, and save.
    Expected: the form opens with the signature box focused. While typing, the same signature
    appears under "Recipients will see". After saving, the card's button reads **Signature**.
80. **Paste one.** Copy your signature from Gmail's settings (with its picture, if it has one)
    and paste it into the box. Then paste a picture copied from your computer.
    Expected: the Gmail signature arrives with its formatting and picture. The picture from
    your computer is left out and a line says why. Dragging a picture onto the box adds
    nothing and a line says to paste instead.
81. **Gmail's signature on offer.** Open a compose window with a Gmail address in From that has
    a signature in Gmail, close it, and edit the ehlo address of the same name in the options.
    Expected: a button "Use the signature Gmail has for this address". Pressing it fills the
    box, and the button goes away.
82. **Switching.** In a new compose window with Gmail's signature in it, choose the ehlo address
    in From, then your Gmail address again.
    Expected: ehlo's signature replaces Gmail's, then Gmail's is back, once, with nothing left
    over above or below it.
83. **An untouched window leaves nothing behind.** Make the ehlo address the default. Open a new
    compose window, type nothing, and close it.
    Expected: the window opens with ehlo's signature. After closing, no new draft is in Drafts.
84. **Your own edit is kept.** With ehlo's signature in the message, change a word of it by
    hand, then choose another address in From.
    Expected: your edited signature stays as you left it.
85. **What arrives.** Send a message as the ehlo address to another mailbox.
    Expected: the message shows ehlo's signature once, formatted, with its picture and a
    working link. The copy under **Sent with ehlo** shows the same.
86. **Gmail sends as before.** Choose the ehlo address, then your Gmail address, and send.
    Expected: the message arrives with Gmail's signature, once, exactly as Gmail sends it
    without ehlo.
87. **A reply.** Reply to a message and choose the ehlo address. Do it once with the quoted
    text folded away (the "…" button) and once with it opened. If you can, repeat with Gmail's
    setting "Insert signature before quoted text" switched the other way.
    Expected: ehlo's signature sits below your reply and above the quoted text. The sent
    message has one signature of yours, and none of Gmail's below the quoted text.
88. **An address without a signature.** Choose an ehlo address that has none.
    Expected: the message keeps the signature it had.
89. **An account without a Gmail signature.** In a Gmail account whose signature is "No
    signature", choose the ehlo address, then the Gmail address.
    Expected: ehlo's signature appears below the text, then is gone again without leaving empty
    lines that grow each time.
90. **A draft reopened.** Write a message as the ehlo address, close the window, and open the
    draft again.
    Expected: the signature is there once, and From shows the ehlo address. Choosing the Gmail
    address removes ehlo's signature.
91. **An address Gmail also sends, with a Gmail signature of its own.** If Gmail has a different
    signature for an alias that is also an ehlo address, choose that address in From, then
    your main Gmail address again.
    Expected: ehlo's signature for it, not Gmail's. Back on the main address, the main
    address's Gmail signature, not the alias's.
92. **Dark theme.** Open the options with the system in dark mode and edit a signature.
    Expected: the signature box and its preview are on white, and readable.
93. **The same signature in Gmail and in ehlo.** Give an ehlo address exactly the signature
    Gmail uses for your Gmail address. Open a new compose window with the Gmail address in
    From, then choose the ehlo address and the Gmail address again.
    Expected: the signature is there the whole time. It is never removed.
94. **Something of your own in the signature.** In a compose window, paste a picture from your
    computer at the end of the signature, then choose another address in From.
    Expected: the signature with your picture stays as you left it.

## Agents

Needs the `ehlo` command from the same commit: `npm run build:cli`, then
`npm install -g ./dist-cli` and `ehlo setup --extension <the ID the options show>`. Write only to
mailboxes of your own.

95. **Nothing new for everyone else.** Update from the released version with Agents never turned
    on.
    Expected: Chrome shows no prompt and does not turn ehlo off. Sending from Gmail works as
    before.
96. **Turning it on.** In the options press **Turn on** under Agents and press **Allow**.
    Expected: Chrome's dialog names cooperating native applications. The card says
    "starting". Press **Restart ehlo**: the options come back by themselves and say "command
    connected" within seconds. Without the press Chrome gets there within a minute. Pressing
    **Deny** instead leaves Agents off, with a line that says why. Before `ehlo setup` was run,
    the card says "waiting for the command" and shows the two commands to run.
97. **A batch.** Run `ehlo guide` past an agent of your choice and have it write to three
    mailboxes of yours. Read, edit one, skip one, press Send.
    Expected: the review page comes to the front by itself. Send stays gray until each message
    was on screen. Two messages arrive, the edited one with your words, both from the ehlo
    address with its signature. The copies are under **Sent with ehlo**. A reply to one joins the
    conversation with its copy.
98. **Stop.** Send a batch of three and press **Stop** during the countdown, then again after the
    first message. Do the second one with `ehlo batch stop`.
    Expected: nothing more is sent until you press **Continue**.
99. **Chrome closed in the middle.** Send a batch of three and quit Chrome after the first. Open
    it again.
    Expected: nothing is sent by itself. The batch is paused in the toolbar panel. After
    **Continue** each of the other two arrives once.
100.  **Without review.** Run `ehlo batch send` with the switch off, then on.
      Expected: refused first. Then the countdown page opens, the icon's ON goes away, and a
      second `ehlo batch send` is refused.
101.  **Gmail alongside.** While a batch is being sent, send a message from Gmail as usual.
      Expected: both arrive.
102.  **Turning it off.** Press **Turn off**, then run `ehlo addresses`.
      Expected: "Cannot reach ehlo". Chrome's page for ehlo still lists the permission, because
      Chrome remembers what you allowed once. Pressing **Turn on** again therefore asks nothing.
