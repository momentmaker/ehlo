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
      'mail.google.com',
      'mail-attachment.googleusercontent.com',
      'api.resend.com',
    ]);
    for (const permission of list) expect(permission.sentence).toMatch(/^[A-Z].+\.$/);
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
});
