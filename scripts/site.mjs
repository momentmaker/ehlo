import { build } from 'esbuild';
import { access, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const OUT = 'dist-site';
const PAGES_BUNDLE = 'node_modules/.cache/ehlo-site/files.mjs';

await rm(OUT, { recursive: true, force: true });
await mkdir(`${OUT}/assets`, { recursive: true });

// The pages are written in TypeScript that shares code with the extension, so that code is
// bundled for Node first and then asked for the files.
await build({
  entryPoints: ['site/files.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: PAGES_BUNDLE,
  logLevel: 'warning',
});
const { siteFiles, SITE, STATIC_PATHS } = await import(pathToFileURL(PAGES_BUNDLE).href);

const files = siteFiles({
  setup: await readFile('docs/setup.md', 'utf8'),
  cloudflare: await readFile('docs/dns-cloudflare.md', 'utf8'),
  agents: await readFile('docs/agents.md', 'utf8'),
  manifest: JSON.parse(await readFile('manifest.json', 'utf8')),
  now: Date.now(),
  site: SITE,
});
for (const file of files) {
  const target = join(OUT, file.path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, file.content);
}

await build({
  entryPoints: { site: 'site/client/main.ts', home: 'site/client/home.ts' },
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: true,
  outdir: `${OUT}/assets`,
  logLevel: 'warning',
});

await cp('src/ui/ehlo.css', `${OUT}/assets/ehlo.css`);
await cp('site/site.css', `${OUT}/assets/site.css`);
// The home page shows the extension's own parts, so their styles come first in its stylesheet.
const homeStyles = [
  await readFile('src/gmail/content.css', 'utf8'),
  await readFile('site/home.css', 'utf8'),
];
await writeFile(`${OUT}/assets/home.css`, homeStyles.join('\n'));
await cp('assets/icon.svg', `${OUT}/favicon.svg`);
await cp('icons/icon-32.png', `${OUT}/icon-32.png`);
await cp('site/static/share.png', `${OUT}/share.png`);
await cp('site/static/grain.svg', `${OUT}/grain.svg`);

// The policy lets a stylesheet load pictures from the site only, so each one it names must be a
// file this script puts in place.
for (const sheet of ['site.css', 'home.css']) {
  const styles = await readFile(`${OUT}/assets/${sheet}`, 'utf8');
  for (const [, address] of styles.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)) {
    if (!STATIC_PATHS.includes(address))
      throw new Error(`${sheet} loads ${address}, which the build does not make.`);
  }
}

for (const path of STATIC_PATHS) {
  await access(join(OUT, path)).catch(() => {
    throw new Error(`The pages load ${path}, and the build did not make it.`);
  });
}
process.stdout.write(`${files.length} files written to ${OUT}/\n`);
