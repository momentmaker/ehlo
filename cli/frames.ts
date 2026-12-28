// Chrome's framing for programs outside the browser: a length of four bytes in the byte order of
// the machine, then that many bytes of JSON.
import { endianness } from 'node:os';

const LITTLE = endianness() === 'LE';
const HEADER = 4;

export function encodeFrame(message: unknown): Buffer {
  const body = Buffer.from(JSON.stringify(message), 'utf8');
  const header = Buffer.alloc(HEADER);
  if (LITTLE) header.writeUInt32LE(body.length);
  else header.writeUInt32BE(body.length);
  return Buffer.concat([header, body]);
}

export function createFrameReader(onMessage: (message: unknown) => void): (chunk: Buffer) => void {
  let held = Buffer.alloc(0);
  return (chunk) => {
    held = Buffer.concat([held, chunk]);
    while (held.length >= HEADER) {
      const length = LITTLE ? held.readUInt32LE(0) : held.readUInt32BE(0);
      if (held.length < HEADER + length) return;
      const body = held.subarray(HEADER, HEADER + length);
      held = held.subarray(HEADER + length);
      onMessage(JSON.parse(body.toString('utf8')));
    }
  };
}
