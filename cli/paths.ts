import { homedir } from 'node:os';
import { join } from 'node:path';

export interface Paths {
  home: string;
  batches: string;
  // Where the programs Chrome starts listen, one for each Chrome profile that has ehlo.
  run: string;
  launcher: string;
}

export function pathsIn(env: Record<string, string | undefined>): Paths {
  const home = env.EHLO_HOME ?? join(homedir(), '.ehlo');
  return {
    home,
    batches: join(home, 'batches'),
    run: join(home, 'run'),
    launcher: join(home, 'ehlo-host'),
  };
}
