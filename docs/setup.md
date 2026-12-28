# Setting up ehlo

ehlo lets you send from your own domain inside Gmail by handing the message to your own
[Resend](https://resend.com) account. This guide takes about fifteen minutes. You need access
to your domain's DNS settings.

## Before you start: replies have to reach you

ehlo only sends. A reply to a message you sent goes to `you@yourdomain.com`, and it reaches
Gmail only if something forwards that address to your Gmail address: your registrar's email
forwarding, [Cloudflare Email Routing](https://developers.cloudflare.com/email-routing/),
[ImprovMX](https://improvmx.com) and similar. If you used Gmail's "Send mail as" before, you
already have this, and nothing about it changes.

To check, send a message to `you@yourdomain.com` from another mailbox. If it does not arrive in
Gmail, set up forwarding first. Without it you could send from your address and never see the
answers.

## 1. Verify your domain in Resend

Resend will only send for a domain once you have shown that it is yours. You show it by adding
a few DNS records where the domain's DNS is managed (your registrar, Cloudflare, or whoever
runs its name servers).

1. Create a Resend account and open [Domains](https://resend.com/domains) → **Add Domain**.
2. Enter your domain. Resend lists the records to add.
3. Add each one at your DNS provider, with the name, type and value exactly as Resend shows
   them. Using Cloudflare? Follow [Resend's records in Cloudflare](dns-cloudflare.md), where
   one button can add them for you. For other providers, Resend's documentation has a page per
   provider, such as <https://resend.com/docs/guides/dns/namecheap>.
4. Press **Verify** in Resend and wait until the domain shows as verified. This can take a few
   minutes, sometimes longer.

What the records are for:

| Record               | Name                           | What it does                                                                                                                                                     |
| -------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TXT                  | `resend._domainkey`            | DKIM. Lets a receiver check that Resend may sign mail for your domain                                                                                            |
| TXT and MX, or CNAME | `send`, sometimes also `rsend` | SPF, and the address bounces return to. Resend lists a TXT and an MX record, or for domains added more recently one or two CNAME records. Add whichever it lists |
| TXT                  | `_dmarc`                       | DMARC. Tells receivers your domain has a policy. Resend does not list this one                                                                                   |

Two things trip people up:

- **Names.** Many providers add the domain by themselves. If Resend shows
  `resend._domainkey.yourdomain.com`, you may have to type only `resend._domainkey`.
- **DMARC.** If your domain has no DMARC record, add one yourself: a TXT record named `_dmarc`
  with the value `v=DMARC1; p=none;`. Without it, receivers are more likely to file your mail
  as spam, most of all from an address they have not seen before.

Once your address is in ehlo (step 4), **Check domain** on its card shows which of these
records the outside world can actually see.

## 2. Create a key that can only send

1. In Resend open **API Keys → Create API Key**.
2. Permission: **Sending access**. Domain: your domain.
3. Copy the key. Resend shows it once.

A key limited this way cannot read your Resend account or send from another domain.

## 3. Install ehlo

Open [ehlo in the Chrome Web Store](https://chromewebstore.google.com/detail/ehlo-send-mail-as-your-ow/inbkimnoaijaphbghaplhkanjdbeenbp)
and press **Add to Chrome**. Chrome keeps it up to date by itself.

### Installing from a zip instead

If you would rather not use the store, or want to run a version you built yourself:

1. Download `ehlo-<version>.zip` from the
   [releases page](https://github.com/momentmaker/ehlo/releases) and unzip it, or build it
   yourself (see the [README](https://github.com/momentmaker/ehlo#development)).
2. Open `chrome://extensions`, turn on **Developer mode**, press **Load unpacked** and choose
   the unzipped folder.

Keep that folder. Chrome runs ehlo from it, and does not update it. To update:

1. Unzip the new version and copy its files over the old ones, into the same folder.
2. At `chrome://extensions`, press the reload arrow on ehlo's card.
3. Reload Gmail.

Do not load the new version from a different folder. Chrome would treat it as a second,
separate extension with empty settings, and your key and addresses would stay with the old
one.

### Moving from a zip to the store

To Chrome, ehlo from the store and ehlo loaded from a folder are two separate extensions, each
with its own settings. Your addresses and your key do not move by themselves.

1. Install ehlo from the store.
2. Add your addresses in its options, as in step 4 below, and send a test.
3. At `chrome://extensions`, remove the ehlo that was loaded from a folder, then reload Gmail.

While both are switched on, one of them steps aside and a notice in Gmail tells you to remove
one.

## 4. Tell ehlo about your address

1. Click ehlo's icon in the toolbar and press **Set up your first address**. (If the icon is
   hidden, it is under the puzzle-piece menu. The options are also at `chrome://extensions`
   under **Details → Extension options**.)
2. Fill in the card: the Gmail account the address belongs to, the address on your domain,
   the name recipients should see, optionally a reply-to address, and the Resend key from
   step 2. A line under the fields shows what recipients will see. Press **Add address**.
3. Press **Send test** on the address's card. A message from your address should arrive in
   Gmail within a few seconds, and the card shows "test sent". That means Resend accepted
   the message. If it is not in your inbox, look in Spam and press **Not spam**: Gmail is often
   wary of an address it has not seen before, more so when the domain has no DMARC record
   (step 1).

If ehlo has already seen the address in Gmail's own "Send mail as" list, it is offered as a
row marked "found in Gmail": press **Set up** and the fields are filled in.

Each address has a color. It marks that address in Gmail's From list, beside the Send button
and while a message is being sent. Choose another under **Edit**.

A second domain needs its own key, because a key with "Sending access" is limited to one
domain. When you add an address on it, choose **A new Resend key** under "Send through" and
paste the key into the same form. Keys are listed under **Connections**, where a key can be
replaced without touching its addresses.

## 5. Use it

Reload Gmail. Compose windows now have one **From** control. It lists your Gmail address, the
addresses you added to ehlo, and any other address Gmail itself can still send as. Each entry
says how it is sent:

- **Gmail**: Gmail sends the message itself, exactly as before.
- **ehlo · Resend**: ehlo sends the message through Resend. For a few seconds you can cancel.
  While such an address is selected, a small `as you@yourdomain.com` marker sits beside the
  Send button.
- **Gmail · may end Jan 2027**: an address Gmail still sends for you today but may stop
  sending in January. **Set up** next to it opens ehlo's options with the address filled in.
  The domain still has to be verified in Resend and have a key, as in steps 1 and 2.

When you reply to a message that was sent to one of your own addresses, that address is
selected for you. An address that is in both Gmail and ehlo is listed once, and ehlo sends it.

A compose window that shows Gmail's own plain From row instead of ehlo's is one ehlo is not
attached to. It sends through Gmail. Whenever Gmail is the one sending, ehlo first checks that
Gmail is set to the address the From control shows, and stops the send if it is not.

If Gmail still has an address that ehlo does not, a notice at the lower left of Gmail offers to
set it up. The × hides it until Gmail is reloaded, and **Don't show again** hides it for good.

Three things differ from sending with Gmail:

- **Stay until the countdown ends.** If you close the window or leave the conversation while
  it still says "Sending as … in 5s", ehlo does not send. A notice at the lower left says so,
  and the message is in Drafts. **Cancel** or the Escape key stops a send during the countdown.
- **"Draft discarded" is expected.** After ehlo has sent your message it removes the leftover
  draft, and Gmail announces that as "Draft discarded". ehlo shows its own "Sent as …" notice
  at the lower left. Do not press Undo: the message has already gone.
- **The message is not in Gmail's Sent folder.** See the next section.

## Signatures

Each address in ehlo can have its own signature. Press **Add signature** on the address's card
(it reads **Signature** once there is one), type or paste it into the form, and save.
Formatting, links, tables and pictures are kept. A picture has to load from an `https` address:
one on your website works, and so does the address Gmail gives a picture you added to a
signature there. A picture pasted straight from your computer is left out, and the form says
so.

If ehlo has seen the signature Gmail uses for that address, the form offers **Use the
signature Gmail has for this address**. ehlo sees it when a compose window is opened with that
address in From, so open one first if the button is not there.

In a compose window:

- Choosing an ehlo address that has a signature puts it in place of the message's signature.
- Choosing a Gmail address, or an ehlo address without a signature, puts back the signature
  the message had.
- A signature you changed by hand in that message is yours, and ehlo leaves it alone. Changing
  only its formatting does not count: ehlo compares the words and the pictures.
- A message without any signature gets ehlo's below your text and above the quoted text.

## Keeping a copy of what you send

Gmail's Sent folder only holds mail that Gmail sent. So that you still have a copy, ehlo adds
a hidden recipient to every message it sends: your Gmail address with `+ehlo` in it, for
example `you+ehlo@gmail.com`. Gmail delivers that to your own mailbox. The copy arrives in the
same mailbox as the rest of your mail. Replies you receive join the same conversation as the
copy.

To see those copies, use any of:

- **Sent with ehlo** in Gmail's left sidebar, under Sent;
- **View copy** on the "Sent as …" notice;
- **Sent with ehlo** in the panel that opens from ehlo's toolbar icon.

To keep the copies out of your inbox, import ehlo's filter once per Gmail account:

1. In ehlo's options, press **Gmail filter ↓** beside the Gmail account. A file named
   `ehlo-gmail-filter.xml` is downloaded.
2. In Gmail open **Settings → See all settings → Filters and Blocked Addresses → Import
   filters**, choose the file, press **Open file**, then **Create filters**.

From then on each copy skips the inbox, is marked read, and gets the label `Sent with ehlo`.
One filter covers every address you send from, including ones you add later.

You can turn the copy off under **Settings** in ehlo's options. Then nothing you send through
ehlo is kept in Gmail, and the three links above disappear.

## The toolbar icon

Clicking ehlo's icon shows the addresses of the Gmail account in the tab in front of you, each
with a word about its health: "ready", "not tested", "test failed" or "no key".

A small amber "!" on the icon means that tab needs something: either it was open while ehlo
was updated and has to be reloaded (the panel has a **Reload tab** button), or one of the
account's addresses has no key or failed its last test.

## Receiving and sending, side by side

ehlo and Resend only send. Mail _to_ your domain reaches Gmail through whatever forwards it
there: ImprovMX, Cloudflare Email Routing, your registrar's forwarding, or similar.

The two do not get in each other's way, because they use different records:

|                            | Records                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------- |
| Your forwarder (receiving) | MX records at the domain itself, and usually an SPF record (TXT) at the domain itself |
| Resend (sending)           | Records under `send` and `resend._domainkey`                                          |
| Both                       | One DMARC record at `_dmarc`                                                          |

So leave your forwarder's records as they are. Do not merge Resend's SPF value into the SPF
record at the domain itself: Resend's lives under `send` on purpose.

## Letting an agent write your mail

An AI agent or a script can draft messages for you to read and approve in the browser, and ehlo
sends them from your address one at a time. It is off until you turn it on.
[Letting an agent write your mail](agents.md) explains how.

## What ehlo does not do

- It does not work in the Gmail mobile apps or in other browsers.
- Schedule send works only with your Gmail address.
- Attachments and pictures together are limited to 25 MB per message, and a message can have
  at most 50 recipients.
- Messages sent through ehlo are not in Gmail's Sent folder. The copy described above is how
  you find them.

## If something goes wrong

| What you see                                              | What to do                                                                                                                                                                              |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No From row                                               | Reload Gmail. Check that the address in the options is listed under the Gmail account you are signed in to                                                                              |
| A notice saying ehlo is not active                        | Reload the Gmail tab. Until you do, that window sends from your Gmail address                                                                                                           |
| "This tab was open before ehlo was updated or turned off" | Press **Reload tab** on the notice or in the toolbar panel. Until you do, nothing is sent through ehlo from that tab                                                                    |
| The card says "test sent" but nothing arrived             | Look in Gmail's Spam folder and press **Not spam**. Add the DMARC record from step 1 if the domain has none. Resend's dashboard shows, under Emails, whether each message was delivered |
| The card shows "no DMARC" or "no DKIM"                    | Open **Check domain** on the card: it names the missing record and what to add. Step 1 explains each record                                                                             |
| "Resend rejected the API key"                             | In the options, under Connections, press **Replace key**, paste the new key and press **Save key**. Check that the key was not deleted in Resend                                        |
| "Resend says … is not verified"                           | Finish step 1. The domain must show as verified in Resend                                                                                                                               |
| "Could not reach Resend"                                  | Check your connection and press Retry. ehlo will not send the message twice                                                                                                             |
| "ehlo could not read …"                                   | Nothing was sent. Try again, or use the "Send through Gmail as … instead" button, which names the address Gmail will use                                                                |

## What leaves your browser

The message goes to Resend, using your key. Nothing goes to the ehlo project: it runs no
server. ehlo uses the InboxSDK library to find Gmail's compose windows, and blocks that
library's own usage reporting. Your key is stored in Chrome's extension storage on your
computer and is never given to the Gmail page. The signatures ehlo keeps, yours and the ones
it has seen Gmail use, are stored in the browser and leave it only as part of the messages you
send.

When you press **Check domain**, ehlo asks Google's public DNS service (`dns.google`) for your
domain's mail records. That request carries the domain name and nothing else: no address, no
key, nothing about any message. ehlo never makes it unless you press the button.
