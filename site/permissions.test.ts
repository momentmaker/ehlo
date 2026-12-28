import { describe, expect, it } from 'vitest';
import manifestText from '../manifest.json?raw';
import { permissionList, type Manifest } from './permissions';

const manifest = JSON.parse(manifestText) as Manifest;

describe('permissionList', () => {
  it('explains everything the extension asks Chrome for', () => {
    const list = permissionList(manifest);
    expect(list.map((permission) => permission.name)).toEqual([
      'storage',
      'scripting',
      'declarativeNetRequest',
      'nativeMessaging',
      'mail.google.com',
      'mail-attachment.googleusercontent.com',
      'api.resend.com',
    ]);
    for (const permission of list) expect(permission.sentence).toMatch(/^[A-Z].+\.$/);
  });

  it('says that the optional one is only asked for when it is needed', () => {
    const optional = permissionList(manifest).find(({ name }) => name === 'nativeMessaging');
    expect(optional?.sentence).toContain('only if you turn on Agents');
  });

  it('stops at a permission it has no sentence for', () => {
    expect(() =>
      permissionList({ permissions: ['storage', 'tabs'], host_permissions: [] }),
    ).toThrow('"tabs"');
  });

  it('stops at a host it has no sentence for', () => {
    expect(() =>
      permissionList({ permissions: [], host_permissions: ['https://example.org/*'] }),
    ).toThrow('"https://example.org/*"');
  });

  it('stops at an optional permission it has no sentence for', () => {
    expect(() => permissionList({ ...manifest, optional_permissions: ['tabs'] })).toThrow('"tabs"');
  });

  it('stops at an optional host it has no sentence for', () => {
    expect(() =>
      permissionList({ ...manifest, optional_host_permissions: ['https://*/*'] }),
    ).toThrow('"https://*/*"');
  });

  it('stops at a content script on a host it has no sentence for', () => {
    expect(() =>
      permissionList({ ...manifest, content_scripts: [{ matches: ['https://example.org/*'] }] }),
    ).toThrow('"https://example.org/*"');
  });

  it('stops at a permission named like something every object has', () => {
    expect(() => permissionList({ permissions: ['constructor'], host_permissions: [] })).toThrow(
      '"constructor"',
    );
  });
});
