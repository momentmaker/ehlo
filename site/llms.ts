import type { SiteConfig } from './config';
import { GUIDE_PAGES } from './guide';

// Written for an AI assistant that someone has asked to help with ehlo. It is the one place
// where the site speaks to a machine, so it says plainly what must never be asked for.
export function llmsText(site: SiteConfig): string {
  const at = site.origin;
  const install =
    site.storeUrl === ''
      ? 'Install ehlo in Chrome. Until it is in the Chrome Web Store, that means downloading the zip from the releases page and loading it unpacked, as section 3 of the guide describes. Chrome runs ehlo from that folder, so it must be kept.'
      : `Install ehlo in Chrome from the Chrome Web Store: ${site.storeUrl} Someone who loaded ehlo from a zip before has a separate copy with its own settings. Section 3 of the guide says how to move.`;
  return `# ehlo

> ehlo is an open-source Chrome extension that keeps a person's own address in Gmail's From. Gmail removes "Send mail as" for addresses Google does not host in January 2027; ehlo sends those messages through the person's own Resend account instead. It runs no server.

This file is for an AI assistant helping someone install and set up ehlo. The whole guide, in one file, is at [llms-full.txt](${at}/llms-full.txt).

## How to help

- Go one step at a time. Give one step, wait until the person says it is done, then give the next.
- Begin by asking three things: the address they want to send from, where their domain's DNS is managed, and whether mail sent to that address already arrives in their Gmail. ehlo only sends. If mail does not arrive yet, that comes first, with a forwarding service such as their registrar's email forwarding, Cloudflare Email Routing or ImprovMX. Without it they could send from the address and never see a reply.
- Say early what ehlo is: an extension for Chrome on a computer. It does not work in the Gmail mobile apps or in other browsers.
- Never ask for the Resend API key, and tell the person not to paste it into this conversation. The key goes into ehlo's options and nowhere else. If they paste it anyway, tell them to delete that key in Resend and create a new one.
- The key needs "Sending access" for their one domain. Full access is more than ehlo needs.
- Do not make up DNS values. They differ from one Resend account to the next, and the person copies them from Resend's Domains page. You can explain what each record is for and where to type it.
- The one record Resend does not list is DMARC: a TXT record named _dmarc with the value v=DMARC1; p=none; and only if the domain has no DMARC record yet.
- Do not merge Resend's SPF value into an SPF record at the domain itself. Resend's lives under the name "send" on purpose, beside whatever receives the domain's mail.
- Have each step checked before moving on: "Verify" in Resend, then "Send test" and "Check domain" on the address's card in ehlo's options. The same check is on the site: ${at}/#check
- When something fails, look in the guide's table "If something goes wrong" before guessing.
- A message sent through ehlo is not in Gmail's Sent folder. ehlo sends a copy to the person's own Gmail address, and the guide explains the filter that files those copies.

## Writing mail for someone who already uses ehlo

That is another task, with its own rules: ${at}/agents.txt. In short, you draft with the \`ehlo\` command, the person approves in their browser, and you write only to people they named.

## The steps

1. Verify the domain in Resend by adding the DNS records it lists.
2. Create a Resend key that can only send.
3. ${install}
4. Add the address in ehlo's options and send a test.
5. Reload Gmail and choose the address in From.

## Pages

- [Setup guide](${at}/guide/)
- [Resend's records in Cloudflare](${at}/guide/cloudflare/)
- [Letting an agent write mail](${at}/guide/agents/)
- [Privacy](${at}/privacy/)
- [Source code](${site.repoUrl})
- [Everything in one file](${at}/llms-full.txt)
`;
}

function absolute(markdown: string, origin: string): string {
  return markdown.replace(
    /\]\(([\w.-]+\.md)(#[^)]*)?\)/g,
    (whole, file: string, fragment: string | undefined) => {
      const path = GUIDE_PAGES[file];
      return path === undefined ? whole : `](${origin}${path}${fragment ?? ''})`;
    },
  );
}

export function llmsFullText(input: {
  setup: string;
  cloudflare: string;
  agents: string;
  site: SiteConfig;
}): string {
  const documents = [input.setup, input.cloudflare, input.agents].map((one) =>
    absolute(one, input.site.origin),
  );
  return [llmsText(input.site), ...documents].join('\n---\n\n');
}
