import { homedir } from 'node:os';
import { isAbsolute, join, normalize, sep } from 'node:path';

export interface Paths {
  home: string;
  batches: string;
  // Where the programs Chrome starts listen, one for each Chrome profile that has ehlo.
  run: string;
  launcher: string;
}

export class PathError extends Error {}

function homeFrom(given: string | undefined): string {
  const wanted = given?.trim() ?? '';
  if (wanted === '') return join(homedir(), '.ehlo');
  const path = wanted.startsWith(`~${sep}`) ? join(homedir(), wanted.slice(2)) : wanted;
  if (!isAbsolute(path)) {
    throw new PathError(
      `EHLO_HOME is "${wanted}". It has to be a whole path that starts with ${sep}, or Chrome cannot find it.`,
    );
  }
  const clean = normalize(path);
  return clean.length > 1 && clean.endsWith(sep) ? clean.slice(0, -1) : clean;
}

export function pathsIn(env: Record<string, string | undefined>): Paths {
  const home = homeFrom(env.EHLO_HOME);
  return {
    home,
    batches: join(home, 'batches'),
    run: join(home, 'run'),
    launcher: join(home, 'ehlo-host'),
  };
}
