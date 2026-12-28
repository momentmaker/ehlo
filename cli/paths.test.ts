import { homedir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pathsIn } from './paths';

describe('the folder of the command', () => {
  it.each([undefined, '', '  '])('is .ehlo in the home folder by itself (%j)', (EHLO_HOME) => {
    expect(pathsIn({ EHLO_HOME }).home).toBe(join(homedir(), '.ehlo'));
  });

  it('can be somewhere else', () => {
    expect(pathsIn({ EHLO_HOME: '/data/ehlo/' }).batches).toBe('/data/ehlo/batches');
  });

  it('understands ~, which not everything that sets a variable does', () => {
    expect(pathsIn({ EHLO_HOME: '~/mail' }).home).toBe(join(homedir(), 'mail'));
  });

  it.each(['mail', './mail', '../mail', '~other/mail'])(
    'cannot be %s, which would be another folder in every directory',
    (EHLO_HOME) => {
      expect(() => pathsIn({ EHLO_HOME })).toThrow('EHLO_HOME');
    },
  );
});
