export interface Manifest {
  permissions: string[];
  host_permissions: string[];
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
  'https://mail.google.com/*':
    'Gmail itself, where ehlo adds the From control and reads the message you are about to send.',
  'https://mail-attachment.googleusercontent.com/*':
    'Where Gmail keeps attachments. ehlo fetches yours from there to put them in the message.',
  'https://api.resend.com/*': 'Resend, which is handed the message together with your key.',
};

function shortName(entry: string): string {
  return entry.replace(/^https:\/\//, '').replace(/\/\*$/, '');
}

export function permissionList(manifest: Manifest): Permission[] {
  return [...manifest.permissions, ...manifest.host_permissions].map((entry) => {
    const sentence = SENTENCES[entry];
    if (sentence === undefined)
      throw new Error(
        `manifest.json asks for "${entry}" and the site has no sentence that explains it. Add one to site/permissions.ts.`,
      );
    return { name: shortName(entry), sentence };
  });
}
