import { execFileSync } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';

const { version } = JSON.parse(await readFile('manifest.json', 'utf8'));
const archive = `ehlo-${version}.zip`;

execFileSync('node', ['scripts/build.mjs'], { stdio: 'inherit' });
await rm(archive, { force: true });
execFileSync('zip', ['-qr', `../${archive}`, '.'], { cwd: 'dist', stdio: 'inherit' });
