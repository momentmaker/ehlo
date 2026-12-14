import type { SiteConfig } from './config';
import { escapeHtml } from './html';

// The one outside service the home page's own check talks to, and only when its button is pressed.
const DNS_SERVICE = 'https://dns.google';

export type VisitEvent = 'install pressed' | 'guide opened' | 'demo used' | 'domain checked';

export function countsVisits(site: SiteConfig): boolean {
  return site.umamiScriptUrl !== '' && site.umamiWebsiteId !== '';
}

export function contentSecurityPolicy(site: SiteConfig): string {
  const counter = countsVisits(site) ? new URL(site.umamiScriptUrl).origin : null;
  return [
    "default-src 'none'",
    counter === null ? "script-src 'self'" : `script-src 'self' ${counter}`,
    "style-src 'self'",
    "img-src 'self'",
    counter === null ? `connect-src ${DNS_SERVICE}` : `connect-src ${DNS_SERVICE} ${counter}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}

export function umamiScript(site: SiteConfig): string {
  if (!countsVisits(site)) return '';
  const src = escapeHtml(site.umamiScriptUrl);
  const id = escapeHtml(site.umamiWebsiteId);
  // Limited to the real domain, so a preview or a local copy counts nothing.
  const domain = escapeHtml(new URL(site.origin).hostname);
  return `<script defer src="${src}" data-website-id="${id}" data-domains="${domain}" data-do-not-track="true"></script>`;
}

// The page's own script counts a press on anything marked this way. Umami's own attribute is
// not used: for a link it holds the visitor on the page until the counter has answered, so a
// slow counter would make the install button look dead.
export function visitEvent(site: SiteConfig, name: VisitEvent): string {
  return countsVisits(site) ? ` data-count="${name}"` : '';
}
