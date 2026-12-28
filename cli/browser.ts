import { readdirSync, rmSync } from 'node:fs';
import { connect } from 'node:net';
import { join } from 'node:path';
import type { AddressesValue, AgentReply, AgentRequest } from '../src/batch/bridge';
import { sameAddress } from '../src/settings/schema';

export class NotReachable extends Error {
  constructor(message?: string) {
    super(
      message ??
        "Cannot reach ehlo. Chrome has to be running, with agents turned on in ehlo's options. The first time, run: ehlo setup",
    );
  }
}

// A Chrome profile that has ehlo, with agents turned on.
export interface Profile {
  instance: string;
  info: AddressesValue;
}

export interface Browser {
  // The profile that can send from all of these addresses, or the first there is.
  choose(from: string[]): Promise<Profile>;
  ask(instance: string, request: AgentRequest): Promise<AgentReply>;
}

const SOCKET = '.sock';
const NOBODY_THERE = new Set(['ECONNREFUSED', 'ENOENT', 'ENOTSOCK']);

function instancesIn(run: string): string[] {
  try {
    return readdirSync(run)
      .filter((name) => name.endsWith(SOCKET))
      .map((name) => name.slice(0, -SOCKET.length));
  } catch {
    return [];
  }
}

export function createBrowser(run: string): Browser {
  // Null when nothing answers there any more.
  function askOne(instance: string, request: AgentRequest): Promise<AgentReply | null> {
    const path = join(run, `${instance}${SOCKET}`);
    return new Promise((resolve, reject) => {
      const parts: Buffer[] = [];
      const connection = connect(path);
      connection.on('error', (error: NodeJS.ErrnoException) => {
        if (!NOBODY_THERE.has(error.code ?? '')) {
          reject(
            new NotReachable(
              `This computer did not let the command connect to ehlo (${error.code ?? error.message}). If an agent runs in a sandbox, it needs access to ${run}.`,
            ),
          );
          return;
        }
        rmSync(path, { force: true });
        resolve(null);
      });
      connection.on('data', (part: Buffer) => parts.push(part));
      connection.on('end', () => {
        try {
          resolve(JSON.parse(Buffer.concat(parts).toString('utf8')) as AgentReply);
        } catch {
          resolve({
            ok: false,
            error: 'Chrome closed the connection before ehlo answered. Ask for the status.',
          });
        }
      });
      connection.end(JSON.stringify(request));
    });
  }

  return {
    async choose(from) {
      const profiles: Profile[] = [];
      let blocked: unknown = null;
      for (const instance of instancesIn(run)) {
        try {
          const reply = await askOne(instance, { type: 'addresses' });
          if (reply?.ok) profiles.push({ instance, info: reply.value as AddressesValue });
        } catch (error) {
          blocked ??= error;
        }
      }
      const hasAll = ({ info }: Profile): boolean =>
        from.every((wanted) => info.addresses.some(({ address }) => sameAddress(address, wanted)));
      // The one that could not be asked may be the one that has these addresses.
      const chosen = profiles.find(hasAll) ?? (blocked === null ? profiles[0] : undefined);
      if (chosen === undefined) throw blocked ?? new NotReachable();
      return chosen;
    },

    async ask(instance, request) {
      const reply = await askOne(instance, request);
      if (reply === null) {
        throw new NotReachable(
          'The Chrome profile that has this batch is not open, or agents were turned off there.',
        );
      }
      return reply;
    },
  };
}
