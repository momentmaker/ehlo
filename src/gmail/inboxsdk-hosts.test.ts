import { describe, expect, it } from 'vitest';
import sdk from '../../node_modules/@inboxsdk/core/inboxsdk.js?raw';
import pageWorld from '../../node_modules/@inboxsdk/core/pageWorld.js?raw';
import rulesText from '../../rules/block-inboxsdk.json?raw';

// ehlo promises that nothing leaves the browser except the message, to Resend. InboxSDK ships
// inside the extension and reports usage to its maker, which a rule blocks. A new version of
// the library could report somewhere new, so every address it names has to be one somebody
// has looked at. When this test fails after an update, look at each new host: if the library
// sends anything there, rules/block-inboxsdk.json must cover it before the update ships.

interface Rule {
  action: { type: string };
  condition: { urlFilter: string; initiatorDomains: string[] };
}

const rules = JSON.parse(rulesText) as Rule[];
const blocked = rules
  .filter((rule) => rule.action.type === 'block' && rule.condition.urlFilter.startsWith('||'))
  .map((rule) => rule.condition.urlFilter.slice(2));
// A filter without a path covers a whole domain and everything under it.
const blockedDomains = blocked.filter((filter) => !filter.includes('/'));

function isBlocked(host: string): boolean {
  return blockedDomains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

// Gmail's own company. The library runs in Gmail's page and names Google's addresses the way
// Gmail itself does.
function isGoogle(host: string): boolean {
  return /(^|\.)(google\.com|gstatic\.com|googleblog\.com|google)$/.test(host);
}

// Where usage events would go. See the test about it below.
const EVENT_SINK = 'pubsub.googleapis.com';

// Named in comments and error messages of the library and of what it bundles. Nothing is sent.
const REFERENCES = [
  'api.jquery.com',
  'bugs.chromium.org',
  'bugs.webkit.org',
  'bugzilla.mozilla.org',
  'css-tricks.com',
  'developer.mozilla.org',
  'drafts.csswg.org',
  'ecma-international.org',
  'en.wikipedia.org',
  'fb.me',
  'feross.org',
  'github.com',
  'jedwatson.github.io',
  'lodash',
  'lodash.com',
  'mathiasbynens.be',
  'mdn.io',
  'mths.be',
  'pajhome.org.uk',
  'plus',
  'reactjs.org',
  'stackoverflow.com',
  'wonko.com',
  'www.ecma-international.org',
  'www.nonblocking.io',
  'www.opensource.org',
  'www.w3.org',
];

function hosts(code: string): string[] {
  const found = [...code.matchAll(/https?:\/\/([a-zA-Z0-9.-]+)/g)].map((match) =>
    (match[1] ?? '').toLowerCase().replace(/\.+$/, ''),
  );
  return [...new Set(found)].sort();
}

describe('the hosts InboxSDK names', () => {
  it('are all ones somebody has looked at', () => {
    const unknown = hosts(`${sdk}\n${pageWorld}`).filter(
      (host) =>
        !isBlocked(host) && !isGoogle(host) && host !== EVENT_SINK && !REFERENCES.includes(host),
    );
    expect(unknown).toEqual([]);
  });

  it("include the maker's own, which the rule blocks for requests from Gmail", () => {
    const makers = hosts(`${sdk}\n${pageWorld}`).filter((host) => host.includes('inboxsdk'));
    expect(makers.length).toBeGreaterThan(0);
    expect(makers.filter((host) => !isBlocked(host))).toEqual([]);
    for (const rule of rules) expect(rule.condition.initiatorDomains).toContain('mail.google.com');
  });

  it('have the address usage events are sent to blocked by name', () => {
    const address = /url: `https:\/\/(pubsub\.googleapis\.com\/v1\/projects\/[a-z]+\/)topics/.exec(
      sdk,
    )?.[1];
    expect(address).toBe('pubsub.googleapis.com/v1/projects/mailfoogae/');
    expect(blocked).toContain(address);
  });

  it('send usage events only with a token that has to be fetched from a blocked address', () => {
    // The events go to a Google Pub/Sub topic, which the rule does not name. They cannot be
    // sent without a token, and the token comes from the maker's own server, which the rule
    // blocks. If the library ever finds another way to that topic, this fails.
    expect(sdk.split(EVENT_SINK)).toHaveLength(2);
    const send = sdk.slice(sdk.indexOf(EVENT_SINK) - 600, sdk.indexOf(EVENT_SINK) + 400);
    expect(send).toContain('await getEventsAccessToken()');
    expect(send).toContain('Authorization: `Bearer ${oauthToken}`');
    const tokenAddress = /url: 'https:\/\/([a-z.]+)\/api\/v2\/events\/oauth'/.exec(sdk)?.[1];
    expect(tokenAddress).toBe('api.inboxsdk.com');
    expect(isBlocked(tokenAddress ?? '')).toBe(true);
    expect(pageWorld).not.toContain(EVENT_SINK);
  });
});
