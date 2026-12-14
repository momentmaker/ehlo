import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

// Run by hand on a Mac when assets/icon.svg changes. The PNG files it writes are committed,
// so building ehlo needs neither Chrome nor sips.
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SIZES = [16, 32, 48, 128];
const LARGE = 512;

const work = await mkdtemp(join(tmpdir(), 'ehlo-icons-'));
const large = join(work, 'icon.png');

execFileSync(
  CHROME,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    `--user-data-dir=${join(work, 'profile')}`,
    '--default-background-color=00000000',
    `--window-size=${LARGE},${LARGE}`,
    `--screenshot=${large}`,
    pathToFileURL(resolve('assets/icon.svg')).href,
  ],
  { stdio: 'ignore' },
);

await mkdir('icons', { recursive: true });
for (const size of SIZES) {
  const out = `icons/icon-${size}.png`;
  execFileSync('sips', ['-z', String(size), String(size), large, '--out', out], {
    stdio: 'ignore',
  });
}
await rm(work, { recursive: true, force: true });
