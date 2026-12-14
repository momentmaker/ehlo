# Resend's records in Cloudflare

This is step 1 of [Setting up ehlo](setup.md), worked through for a domain whose DNS is at
Cloudflare. If your DNS is elsewhere, the same records apply: follow step 1 of the main guide.

## The quick way: let Resend add them

1. In Resend, open [Domains](https://resend.com/domains) and add your domain.
2. Press **Sign in to Cloudflare**.
3. Approve the request Cloudflare shows. Resend adds its records by itself.
4. Wait a few minutes until Resend shows the domain as verified.

Then add the DMARC record below, which Resend does not add.

## By hand

In Cloudflare, open your domain, then **DNS → Records → Add record**. Add each record Resend
lists. Copy every value from Resend's page: the values differ from one account to the next.

| Resend shows                           | In Cloudflare                                                               |
| -------------------------------------- | --------------------------------------------------------------------------- |
| A TXT record named `resend._domainkey` | Type **TXT**, Name `resend._domainkey`, Content: the value from Resend      |
| A TXT record named `send`              | Type **TXT**, Name `send`, Content: the value from Resend                   |
| An MX record named `send`              | Type **MX**, Name `send`, Mail server: the value from Resend, Priority `10` |

Type the name without your domain: `send`, not `send.yourdomain.com`. Cloudflare adds the
domain by itself. If you send from a subdomain, Resend shows names such as `send.mail`: type
them as shown, still without the main domain.

For domains added more recently, Resend lists CNAME records instead of the two `send` records,
usually one named `send` and one named `rsend`. Add each with Proxy status set to **DNS only**
(the gray cloud). A proxied record never verifies.

## The DMARC record

**Add record** once more:

- Type **TXT**
- Name `_dmarc`
- Content `v=DMARC1; p=none;`

If a `_dmarc` record already exists, leave it as it is.

## If you receive mail through Cloudflare Email Routing

Nothing to change. Email Routing keeps its MX records and its SPF record at the domain itself,
and Resend's records live under `send` and `resend._domainkey`, so they do not collide.

## Check it

Press **Verify** in Resend. Once your address is in ehlo, **Check domain** on its card shows
which records the outside world can see. A record you have just added can take a few minutes
to appear.
