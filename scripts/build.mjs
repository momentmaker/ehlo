import { build } from 'esbuild';
import { cp, mkdir, rm } from 'node:fs/promises';

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });

await build({
  entryPoints: {
    background: 'src/background/index.ts',
    options: 'src/options/options.ts',
    popup: 'src/popup/popup.ts',
    review: 'src/review/review.ts',
    content: 'src/gmail/content.ts',
  },
  bundle: true,
  format: 'iife',
  target: 'chrome116',
  outdir: 'dist',
  logLevel: 'info',
});

await cp('manifest.json', 'dist/manifest.json');
await cp('src/options/options.html', 'dist/options.html');
await cp('src/options/options.css', 'dist/options.css');
await cp('src/ui/ehlo.css', 'dist/ehlo.css');
await cp('src/popup/popup.html', 'dist/popup.html');
await cp('src/popup/popup.css', 'dist/popup.css');
await cp('src/review/review.html', 'dist/review.html');
await cp('src/review/review.css', 'dist/review.css');
await cp('icons', 'dist/icons', { recursive: true });
await cp('src/gmail/content.css', 'dist/content.css');
await cp('rules/block-inboxsdk.json', 'dist/block-inboxsdk.json');
await cp('node_modules/@inboxsdk/core/pageWorld.js', 'dist/pageWorld.js');
