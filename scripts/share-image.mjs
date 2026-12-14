import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

// Run by hand on a Mac when assets/share.svg changes. The PNG it writes is committed, so
// building the site needs no Chrome.
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = 'site/static/share.png';

const work = await mkdtemp(join(tmpdir(), 'ehlo-share-'));
await mkdir('site/static', { recursive: true });

execFileSync(
  CHROME,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    `--user-data-dir=${join(work, 'profile')}`,
    '--window-size=1200,630',
    `--screenshot=${resolve(OUT)}`,
    pathToFileURL(resolve('assets/share.svg')).href,
  ],
  { stdio: 'ignore' },
);
await rm(work, { recursive: true, force: true });
