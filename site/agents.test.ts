import { describe, expect, it } from 'vitest';
import changelog from '../CHANGELOG.md?raw';
import cliReadme from '../cli/README.md?raw';
import { AGENT_GUIDE } from '../cli/guide';
import agents from '../docs/agents.md?raw';
import setup from '../docs/setup.md?raw';
import readme from '../README.md?raw';
import { SITE } from './config';
import { llmsText } from './llms';

const TEXTS = {
  readme,
  cliReadme,
  agents,
  setup,
  changelog,
  guide: AGENT_GUIDE,
  llms: llmsText(SITE),
};

describe('what is written about agents', () => {
  it.each(Object.entries(TEXTS))(
    'never tells anyone to run or install the npm package that is somebody else’s (%s)',
    (_name, text) => {
      expect(text).not.toMatch(/\b(npx|npm (i|install|exec)( -g| --global)?) ehlo(?!-cli)\b/);
    },
  );

  it('tells people Resend’s rule before how to install', () => {
    const rule = agents.indexOf('explicitly opted in');
    expect(rule).toBeGreaterThan(-1);
    expect(rule).toBeLessThan(agents.indexOf('npm install'));
  });

  it('says what the switch means in the words the options use', () => {
    const words = 'anything that can run a command on this computer can send mail as you';
    expect(agents.replace(/\s+/g, ' ')).toContain(words);
  });
});
