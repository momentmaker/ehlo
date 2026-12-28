import { chmodSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:net';
import type { Server, Socket } from 'node:net';
import { join } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { MAX_BATCH_BYTES } from '../src/batch/checks';
import type { AgentReply, FromExtension, FromHost } from '../src/batch/bridge';
import { createFrameReader, encodeFrame } from './frames';

export interface HostOptions {
  input: Readable;
  output: Writable;
  run: string;
  version: string;
  onEnd(): void;
}

const INSTANCE = /^[0-9a-f]{8}$/;
// A batch, and the little that is wrapped around it. Chrome closes the connection at 1 MB.
const MAX_REQUEST_BYTES = MAX_BATCH_BYTES + 20_000;

function fileNumber(path: string): number | null {
  return statSync(path, { throwIfNoEntry: false })?.ino ?? null;
}

// Started by Chrome when ehlo connects, and ended when Chrome closes its side. It only passes
// messages on: what may be done is decided in the extension.
export function runHost(options: HostOptions): void {
  const { input, output, run } = options;
  const waiting = new Map<number, (reply: AgentReply) => void>();
  let lastId = 0;
  let server: Server | null = null;
  let own: { path: string; file: number | null } | null = null;

  const tell = (message: FromHost): void => void output.write(encodeFrame(message));

  function serve(connection: Socket): void {
    const answer = (reply: AgentReply): void => void connection.end(JSON.stringify(reply));
    const parts: Buffer[] = [];
    let size = 0;
    connection.on('error', () => connection.destroy());
    connection.on('data', (part: Buffer) => {
      size += part.length;
      if (size <= MAX_REQUEST_BYTES) parts.push(part);
    });
    connection.on('end', () => {
      if (size > MAX_REQUEST_BYTES) {
        answer({ ok: false, error: 'This is too large to hand to Chrome at once.' });
        return;
      }
      let request: unknown;
      try {
        request = JSON.parse(Buffer.concat(parts).toString('utf8'));
      } catch {
        answer({ ok: false, error: 'The request could not be read.' });
        return;
      }
      lastId += 1;
      const id = lastId;
      waiting.set(id, answer);
      tell({ kind: 'request', id, request });
    });
  }

  function listen(instance: string): void {
    mkdirSync(run, { recursive: true, mode: 0o700 });
    chmodSync(run, 0o700);
    const path = join(run, `${instance}.sock`);
    // Left behind by a crash, or by a host that is just ending.
    rmSync(path, { force: true });
    server = createServer({ allowHalfOpen: true }, serve);
    server.on('error', (error) => {
      process.stderr.write(`ehlo: cannot listen at ${path}: ${error.message}\n`);
      end();
    });
    server.listen(path, () => {
      chmodSync(path, 0o600);
      own = { path, file: fileNumber(path) };
      tell({ kind: 'ready', version: options.version });
    });
  }

  function end(): void {
    // Closing a server deletes the file at its path, which by now may be that of the next host.
    if (own !== null && fileNumber(own.path) === own.file) server?.close();
    options.onEnd();
  }

  input.on(
    'data',
    createFrameReader((message) => {
      const said = message as FromExtension;
      if (said.kind === 'hello' && server === null && INSTANCE.test(said.instance)) {
        listen(said.instance);
      }
      if (said.kind === 'reply') {
        waiting.get(said.id)?.(said.reply);
        waiting.delete(said.id);
      }
    }),
  );
  input.on('end', end);
}
