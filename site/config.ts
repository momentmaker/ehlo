import { SITE_URL } from '../src/ui/links';

export interface SiteConfig {
  origin: string;
  repoUrl: string;
  storeUrl: string;
  umamiScriptUrl: string;
  umamiWebsiteId: string;
}

export const SITE: SiteConfig = {
  origin: SITE_URL,
  repoUrl: 'https://github.com/momentmaker/ehlo',
  // The listing in the Chrome Web Store. Emptied, the install button leads to the guide instead.
  storeUrl:
    'https://chromewebstore.google.com/detail/ehlo-send-mail-as-your-ow/inbkimnoaijaphbghaplhkanjdbeenbp',
  // Empty either of these two and the site is built without counting visits.
  umamiScriptUrl: 'https://analytics.jivx.com/script.js',
  umamiWebsiteId: '7b654a46-1a68-49a6-ac53-ed541a710f2e',
};
