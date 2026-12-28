export interface Manifest {
  permissions: string[];
  host_permissions: string[];
  optional_permissions?: string[];
  optional_host_permissions?: string[];
  content_scripts?: { matches: string[] }[];
}

export interface Permission {
  name: string;
  sentence: string;
}

const SENTENCES: Record<string, string> = {
  storage:
    "Keeps your addresses, signatures, settings and Resend key in Chrome's own storage for extensions, on your computer.",
  scripting:
    "Reads one value from Gmail's page, and loads the library that finds Gmail's compose windows.",
  declarativeNetRequest:
    "Blocks that library's reports to its maker, so that using ehlo tells nobody anything.",
  nativeMessaging:
    'Asked for only if you turn on Agents. It lets the ehlo command on your own computer hand ehlo drafts for you to approve.',
  'https://mail.google.com/*':
    'Gmail itself, where ehlo adds the From control and reads the message you are about to send.',
  'https://mail-attachment.googleusercontent.com/*':
    'Where Gmail keeps attachments. ehlo fetches yours from there to put them in the message.',
  'https://api.resend.com/*': 'Resend, which is handed the message together with your key.',
};

function shortName(entry: string): string {
  return entry.replace(/^https:\/\//, '').replace(/\/\*$/, '');
}

// Every way a manifest can reach something: what it asks for now, what it may ask for later,
// and the pages its content scripts run on, which need no host permission of their own.
function everythingAsked(manifest: Manifest): string[] {
  const entries = [
    ...manifest.permissions,
    ...(manifest.optional_permissions ?? []),
    ...manifest.host_permissions,
    ...(manifest.optional_host_permissions ?? []),
    ...(manifest.content_scripts ?? []).flatMap((script) => script.matches),
  ];
  return [...new Set(entries)];
}

export function permissionList(manifest: Manifest): Permission[] {
  return everythingAsked(manifest).map((entry) => {
    const sentence = Object.hasOwn(SENTENCES, entry) ? SENTENCES[entry] : undefined;
    if (sentence === undefined)
      throw new Error(
        `manifest.json asks for "${entry}" and the site has no sentence that explains it. Add one to site/permissions.ts.`,
      );
    return { name: shortName(entry), sentence };
  });
}
