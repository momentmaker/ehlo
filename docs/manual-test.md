# Manual test checklist

Run this against a real Gmail account before each release, and again after Gmail removes
third-party "Send mail as" in January 2027. `src/gmail/` reads Gmail's page, and only a real
Gmail page can show that it still reads it correctly.

## Before you start

- `npm run build`, then load `dist/` at `chrome://extensions` (Load unpacked) and reload Gmail.
- In ehlo's options: a Resend key, one custom address for this Gmail account, undo set to 5
  seconds, blind copy on.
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
15. **Wrong key.** Save the key `re_invalid` in the options, send.
    Expected: "Resend rejected the API key. Check it in ehlo's options." The draft is intact.
    Restore the key. Press Send again without reopening the window: it sends.
16. **Offline.** Turn the network off in DevTools, send.
    Expected: "Could not reach Resend…" with Retry. Turn the network on, press Retry: exactly
    one message arrives.
17. **Schedule send, custom address.** From = custom address, open the arrow next to Send,
    choose Schedule send.
    Expected: the date picker does not open, and a message says Schedule send is not supported
    for custom addresses.
18. **Schedule send, Gmail address.** From = Gmail address, schedule a message.
    Expected: Gmail schedules it as usual. Delete it from Scheduled afterwards.

## From and fail closed

19. **Gmail address untouched.** New message, From = Gmail address, Send.
    Expected: Gmail sends it itself. It appears in Gmail's Sent folder.
20. **Wrong-From warning.** Reply to a message that was sent to the custom address, change From
    to the Gmail address, Send.
    Expected: "This conversation was sent to … Send from Gmail anyway?" Cancel keeps the
    draft. "Send from Gmail" sends from Gmail.
21. **Send from Gmail instead.** Trigger 11, then press "Send from Gmail address instead".
    Expected: Gmail sends it. Then, in a new message with the custom address, Send goes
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
    in the options, reopen compose: the From row lists only that account's addresses.
24. **Popped-out compose.** Shift-click Compose to open it in its own window.
    Expected: either the From row appears and sending works, or within about ten seconds a
    red banner says ehlo is not active. A window with neither is a failure.
25. **Extension reloaded under the page.** With Gmail open, press the reload arrow for ehlo at
    `chrome://extensions`, then press Send with a custom address in an already open window.
    Expected: a red banner asking to reload the Gmail tab. Nothing leaves from the Gmail
    address.
26. **Leaving mid-send.** Press Send, and during the countdown try to close the tab.
    Expected: the browser asks whether to leave.

## Privacy

27. **InboxSDK reporting.** Open DevTools → Network on the Gmail tab, filter for `inboxsdk`,
    reload Gmail, open a compose window.
    Expected: every request to `inboxsdk.com` is shown as blocked. None has a status code.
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
    Expected: next to Gmail's "Draft discarded", a green notice "Sent as …" for about ten
    seconds.
32. **Leaving during the countdown.** In an inline reply with the custom address, press Send
    and go back to the inbox before the countdown ends.
    Expected: a red notice says ehlo did not send the message and that it is in Drafts.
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
    Expected: a red notice says two copies are installed. There is one From row, and a message
    sent now arrives once. Remove the second copy afterwards.
36. **Cc and Bcc.** Send with one address each in To, Cc and Bcc.
    Expected: all three receive it, and the Bcc address is not visible to the others.
