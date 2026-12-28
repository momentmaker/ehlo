import { build } from 'esbuild';
import { chmod, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const OUT = 'dist-cli';
const { version, license } = JSON.parse(await readFile('package.json', 'utf8'));

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

// One file without dependencies: installing it runs nobody else's code.
await build({
  entryPoints: ['cli/ehlo.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  outfile: `${OUT}/ehlo.mjs`,
  banner: { js: '#!/usr/bin/env node' },
  define: { EHLO_VERSION: JSON.stringify(version) },
  logLevel: 'info',
});
await chmod(`${OUT}/ehlo.mjs`, 0o755);

const published = {
  name: 'ehlo-cli',
  version,
  description:
    'Lets an AI agent or a script draft mail for ehlo, the Chrome extension that sends from your own address in Gmail. You approve it in the browser.',
  license,
  type: 'module',
  bin: { ehlo: 'ehlo.mjs' },
  files: ['ehlo.mjs'],
  engines: { node: '>=20' },
  os: ['darwin', 'linux'],
  keywords: ['email', 'gmail', 'resend', 'agent', 'mcp', 'cli'],
  homepage: 'https://ehlo.orchurate.com/guide/agents/',
  repository: { type: 'git', url: 'git+https://github.com/momentmaker/ehlo.git' },
  bugs: 'https://github.com/momentmaker/ehlo/issues',
};
await writeFile(`${OUT}/package.json`, `${JSON.stringify(published, null, 2)}\n`);
await cp('cli/README.md', `${OUT}/README.md`);
await cp('LICENSE', `${OUT}/LICENSE`);
