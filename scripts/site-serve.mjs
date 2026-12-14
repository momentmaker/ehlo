import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import process from 'node:process';
import { URL } from 'node:url';

// A look at dist-site/ the way GitHub Pages serves it: a folder answers with its index.html,
// and anything missing answers with 404.html.
const ROOT = 'dist-site';
const PORT = Number(process.env.PORT ?? 4173);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
};

// Anything that cannot be read is a 404: a missing file, a folder, a path outside the site.
function read(file) {
  if (!file.startsWith(`${ROOT}/`)) return null;
  return readFile(file).catch(() => null);
}

createServer(async (request, response) => {
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  const path = decodeURIComponent(pathname);
  const file = join(ROOT, path.endsWith('/') ? `${path}index.html` : path);
  const found = await read(file);
  const body = found ?? (await readFile(join(ROOT, '404.html')));
  const type =
    found === null ? TYPES['.html'] : (TYPES[extname(file)] ?? 'application/octet-stream');
  response.writeHead(found === null ? 404 : 200, { 'Content-Type': type });
  response.end(body);
}).listen(PORT, '127.0.0.1', () => {
  process.stdout.write(`http://localhost:${PORT}/\n`);
});
