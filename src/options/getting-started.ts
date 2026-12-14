import { el } from '../ui/dom';
import {
  GUIDE_CLOUDFLARE_URL,
  GUIDE_DNS_URL,
  RESEND_DOMAINS_URL,
  RESEND_KEYS_URL,
} from '../ui/links';

function link(text: string, href: string): HTMLAnchorElement {
  return el('a', {
    text,
    attrs: {
      href,
      target: '_blank',
      rel: 'noopener',
      'aria-label': `${text} (opens in a new tab)`,
    },
  });
}

// The part of setting up that happens outside ehlo, in the order it has to happen.
export function gettingStarted(): HTMLElement {
  return el('ol', { class: 'steps' }, [
    el('li', {}, [
      el('b', {}, [link('Add your domain in Resend.', RESEND_DOMAINS_URL)]),
      ' Resend lists a few DNS records to add where your domain is managed. Help: ',
      link('using Cloudflare', GUIDE_CLOUDFLARE_URL),
      ' or ',
      link('any other provider', GUIDE_DNS_URL),
      '.',
    ]),
    el('li', {}, [
      el('b', {}, [link('Create a key that can only send.', RESEND_KEYS_URL)]),
      ' Choose the permission "Sending access" and limit it to that domain.',
    ]),
    el('li', {}, [
      el('b', { text: 'Add your address.' }),
      ' Fill in the form below and paste the key.',
    ]),
    el('li', {}, [
      el('b', { text: 'Send a test and check the domain.' }),
      ' Both are buttons on the card that appears.',
    ]),
  ]);
}

export function newDomainHint(): HTMLElement {
  return el('p', { class: 'new-domain-hint muted small' }, [
    'New domain? ',
    link('Add it in Resend', RESEND_DOMAINS_URL),
    ' first, then ',
    link('create a key for it', RESEND_KEYS_URL),
    '.',
  ]);
}
