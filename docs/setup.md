# Setting up ehlo

ehlo lets you send from your own domain inside Gmail by handing the message to your own
[Resend](https://resend.com) account. This guide takes about fifteen minutes. You need access
to your domain's DNS settings.

ehlo only sends. Receiving mail for your domain in Gmail keeps working the way it does today,
through whatever forwards `you@yourdomain.com` to your Gmail address (your registrar's email
forwarding, Cloudflare Email Routing, ImprovMX and similar). If mail to your domain does not
reach Gmail yet, set that up first.

## 1. Verify your domain in Resend

1. Create a Resend account and open **Domains → Add Domain**.
2. Enter your domain.
3. Resend lists DNS records to add. Add each one at your DNS provider exactly as shown.
4. Press **Verify** in Resend and wait until the domain shows as verified.

Add a DMARC record too if your domain has none. Without one, some receivers treat your mail
with more suspicion. A minimal one is a TXT record at `_dmarc.yourdomain.com` with the value
`v=DMARC1; p=none;`.

## 2. Create a key that can only send

1. In Resend open **API Keys → Create API Key**.
2. Permission: **Sending access**. Domain: your domain.
3. Copy the key. Resend shows it once.

A key limited this way cannot read your Resend account or send from another domain.

## 3. Install ehlo

Until ehlo is in the Chrome Web Store:

1. Download `ehlo-<version>.zip` from the releases page and unzip it, or build it yourself
   (see the README).
2. Open `chrome://extensions`, turn on **Developer mode**, press **Load unpacked** and choose
   the unzipped folder.

Keep that folder. Chrome runs ehlo from it.

### Updating to a new version

1. Unzip the new version and copy its files over the old ones, into the same folder.
2. At `chrome://extensions`, press the reload arrow on ehlo's card.
3. Reload Gmail.

Do not load the new version from a different folder. Chrome would treat it as a second,
separate extension with empty settings, and your key and addresses would stay with the old
one. If two copies are ever switched on at once, one of them steps aside and a banner in Gmail
tells you to remove one.

## 4. Tell ehlo about your address

1. On ehlo's card at `chrome://extensions`, open **Details → Extension options**.
2. Paste the Resend key and save.
3. Add an address: the Gmail account it belongs to, the address on your domain, the name
   recipients should see, and optionally a reply-to address. Mark it as default if new
   messages should start with it.
4. Press **Send test message**. A message from your address should arrive in Gmail within a
   few seconds.

## 5. Use it

Reload Gmail. Every compose window now has a **From** row listing your Gmail address and the
addresses you added.

- Choose your own address and press Send. ehlo sends the message through Resend. For a few
  seconds you can cancel.
- Choose your Gmail address and Gmail sends the message itself, exactly as before.
- When you reply to a message that was sent to your own address, ehlo selects that address
  for you.
- A compose window with no From row is one ehlo is not attached to. It sends from your Gmail
  address.

Three things differ from sending with Gmail:

- **Stay until the countdown ends.** If you close the window or leave the conversation while
  it still says "Sending as … in 5s", ehlo does not send. A red notice at the bottom of the
  page says so, and the message is in Drafts.
- **"Draft discarded" is expected.** After ehlo has sent your message it removes the leftover
  draft, and Gmail announces that as "Draft discarded". ehlo shows its own green "Sent as …"
  notice next to it. Do not press Undo: the message has already gone.
- **The message is not in Gmail's Sent folder.** See the next section.

Until January 2027 Gmail may still show its own "From" choice above ehlo's row. ehlo's row is
the one that decides whether ehlo sends the message.

## Keeping a copy of what you send

Gmail's Sent folder only holds mail that Gmail sent. So that you still have a copy, ehlo adds
your Gmail address as a hidden recipient of every message it sends. The copy arrives in your
inbox.

To keep those copies out of the inbox:

1. In Gmail open **Settings → See all settings → Filters and Blocked Addresses → Create a new
   filter**.
2. In **From**, enter your own-domain address. Press **Create filter**.
3. Tick **Skip the Inbox (Archive it)**, **Mark as read**, **Never send it to Spam**, and
   **Apply the label**, with a label such as `Sent as me`.

You can turn the copy off in ehlo's options. Then nothing you send through ehlo is kept in
Gmail.

## What ehlo does not do

- It does not work in the Gmail mobile apps or in other browsers.
- Schedule send works only with your Gmail address.
- Attachments and pictures together are limited to 25 MB per message, and a message can have
  at most 50 recipients.
- Messages sent through ehlo are not in Gmail's Sent folder. The copy described above is how
  you find them.

## If something goes wrong

| What you see                           | What to do                                                                                                 |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| No From row                            | Reload Gmail. Check that the address in the options is listed under the Gmail account you are signed in to |
| A red banner saying ehlo is not active | Reload the Gmail tab. Until you do, that window sends from your Gmail address                              |
| "Resend rejected the API key"          | Paste the key again in the options. Check that it was not deleted in Resend                                |
| "Resend says … is not verified"        | Finish step 1. The domain must show as verified in Resend                                                  |
| "Could not reach Resend"               | Check your connection and press Retry. ehlo will not send the message twice                                |
| "ehlo could not read …"                | Nothing was sent. Try again, or use "Send from Gmail address instead"                                      |

## What leaves your browser

The message goes to Resend, using your key. Nothing goes to the ehlo project: it runs no
server. ehlo uses the InboxSDK library to find Gmail's compose windows, and blocks that
library's own usage reporting. Your key is stored in Chrome's extension storage on your
computer and is never given to the Gmail page.
