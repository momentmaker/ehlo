import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

// Run by hand on a Mac when the pictures for the Chrome Web Store listing, the README and the
// repository's share picture should change. The
// PNG files it writes to store/images/ are committed. Each picture is a scene of
// store/scenes.ts, drawn with the extension's own parts and photographed by Chrome.
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = 'store/images';

// Width and height are the page's size; scale turns it into the pixels the store asks for.
const PICTURES = [
  { file: 'screenshot-1-from.png', scene: 'from', width: 800, height: 500, scale: 1.6 },
  { file: 'screenshot-2-send.png', scene: 'send', width: 800, height: 500, scale: 1.6 },
  { file: 'screenshot-3-signatures.png', scene: 'signatures', width: 800, height: 500, scale: 1.6 },
  { file: 'screenshot-4-check.png', scene: 'check', width: 800, height: 500, scale: 1.6 },
  { file: 'screenshot-5-yours.png', scene: 'yours', width: 800, height: 500, scale: 1.6 },
  { file: 'promo-marquee-1400x560.png', scene: 'marquee', width: 875, height: 350, scale: 1.6 },
  { file: 'promo-small-440x280.png', scene: 'tile', width: 550, height: 350, scale: 0.8 },
  { file: 'github-social-1280x640.png', scene: 'social', width: 800, height: 400, scale: 1.6 },
  { file: 'readme-review.png', scene: 'review', width: 800, height: 500, scale: 1.6 },
];

// `npm run store-images -- review` takes that one picture and leaves the others alone.
const only = process.argv.slice(2);
const wanted = PICTURES.filter(({ scene }) => only.length === 0 || only.includes(scene));
if (wanted.length === 0) throw new Error(`No scene is called ${only.join(' or ')}.`);

const work = await mkdtemp(join(tmpdir(), 'ehlo-store-'));
await build({
  entryPoints: ['store/scenes.ts'],
  bundle: true,
  format: 'iife',
  target: 'chrome116',
  outfile: join(work, 'scenes.js'),
  logLevel: 'warning',
  define: { REVIEW_PAGE: JSON.stringify(await readFile('src/review/review.html', 'utf8')) },
});
await cp('store/scenes.html', join(work, 'scenes.html'));
await cp('store/scenes.css', join(work, 'scenes.css'));
await cp('src/ui/ehlo.css', join(work, 'ehlo.css'));
await cp('src/review/review.css', join(work, 'review.css'));
await cp('store/review-picture.css', join(work, 'review-picture.css'));
await cp('site/site.css', join(work, 'site.css'));
await cp('site/static/grain.svg', join(work, 'grain.svg'));
const homeStyles = [
  await readFile('src/gmail/content.css', 'utf8'),
  await readFile('site/home.css', 'utf8'),
];
await writeFile(join(work, 'home.css'), homeStyles.join('\n'));
await mkdir(OUT, { recursive: true });

function photograph(scene, width, height, scale, file) {
  execFileSync(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      `--user-data-dir=${join(work, 'profile')}`,
      '--blink-settings=preferredColorScheme=1',
      '--default-background-color=00000000',
      `--force-device-scale-factor=${scale}`,
      `--window-size=${width},${height}`,
      '--virtual-time-budget=2000',
      `--screenshot=${resolve(file)}`,
      `${pathToFileURL(join(work, 'scenes.html')).href}#${scene}`,
    ],
    { stdio: 'ignore' },
  );
}

for (const picture of wanted)
  photograph(picture.scene, picture.width, picture.height, picture.scale, join(OUT, picture.file));

// The store's icon: drawn large, then brought down to 128 pixels.
if (only.length === 0) {
  const large = join(work, 'icon.png');
  photograph('icon', 512, 512, 1, large);
  execFileSync('sips', ['-z', '128', '128', large, '--out', join(OUT, 'icon-128.png')], {
    stdio: 'ignore',
  });
}

await rm(work, { recursive: true, force: true });
process.stdout.write(`Pictures written to ${OUT}/: ${wanted.map(({ file }) => file).join(', ')}\n`);
