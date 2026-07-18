import { describe, expect, it } from 'vitest';
import { parseBitwardenJson, parseChromeCsv } from './credential-import';

describe('credential file imports', () => {
  it('preserves Bitwarden notes, custom fields, metadata, TOTP, and passkeys', () => {
    const result = parseBitwardenJson(JSON.stringify({
      encrypted: false,
      folders: [{ id: 'folder-1', name: 'Personal' }],
      items: [{
        id: 'item-1', type: 1, name: 'Example', folderId: 'folder-1', favorite: true,
        creationDate: '2026-01-02T03:04:05Z', revisionDate: '2026-02-03T04:05:06Z',
        notes: 'Recovery details', fields: [{ name: 'Question', value: 'Answer', type: 1 }],
        passwordHistory: [{ password: 'old-password', lastUsedDate: '2025-01-01T00:00:00Z' }],
        login: {
          username: 'person@example.com', password: 'secret-password',
          totp: 'JBSWY3DPEHPK3PXP',
          uris: [
            { match: 0, uri: 'https://accounts.example.com/login' },
            { uri: 'example.com' },
            { uri: '192.168.1.10:8443' },
            { uri: 'openai auth' },
          ],
          fido2Credentials: [{ credentialId: 'credential', keyValue: 'private-key', rpId: 'example.com' }],
        },
      }],
    }), 1000);

    expect(result.accounts).toHaveLength(1);
    expect(result.accounts[0]).toMatchObject({
      issuer: 'Example', account: 'person@example.com', password: 'secret-password',
      notes: 'Recovery details', keywords: ['accounts.example.com', 'example.com', '192.168.1.10', 'openai auth'],
      customFields: [{ name: 'Question', value: 'Answer', type: 1 }],
      passkeys: [{ credentialId: 'credential', keyValue: 'private-key', rpId: 'example.com' }],
      importMetadata: { source: 'bitwarden', sourceId: 'item-1', folderName: 'Personal', favorite: true },
    });
    expect(result.accounts[0]!.otpUri).toContain('otpauth://totp/');
    expect(result.accounts[0]!.importMetadata?.passwordHistory).toHaveLength(1);
  });

  it('keeps an unsupported Bitwarden TOTP value instead of dropping it', () => {
    const [account] = parseBitwardenJson(JSON.stringify({
      encrypted: false,
      items: [{ type: 1, name: 'Example', fields: [], login: { username: 'user', totp: 'not base32!' } }],
    })).accounts;
    expect(account?.otpUri).toBe('');
    expect(account?.customFields).toContainEqual({ name: 'Bitwarden TOTP', value: 'not base32!' });
  });

  it('parses quoted Chrome CSV fields including commas and newlines', () => {
    const result = parseChromeCsv([
      'name,url,username,password,note',
      '"Example, Inc",https://login.example.com/path,user@example.com,"p,a,s,s","line 1',
      'line 2"',
    ].join('\n'), 123);
    expect(result.accounts).toEqual([expect.objectContaining({
      issuer: 'Example, Inc', account: 'user@example.com', password: 'p,a,s,s', otpUri: '',
      notes: 'line 1\nline 2', keywords: ['login.example.com'], createdAt: 123,
    })]);
  });

  it('rejects encrypted Bitwarden exports and unrelated CSV files', () => {
    expect(() => parseBitwardenJson('{"encrypted":true,"items":[]}')).toThrow('encrypted-bitwarden-export');
    expect(() => parseChromeCsv('first,last\nA,B')).toThrow('invalid-chrome-csv');
  });
});
