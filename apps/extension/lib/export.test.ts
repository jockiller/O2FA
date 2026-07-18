import { describe, expect, it } from 'vitest';
import { buildPlaintextExport, plaintextExportFilename } from './export';
import type { OtpAccount } from './types';

const account: OtpAccount = {
  id: 'internal-id',
  issuer: 'Example',
  account: 'user@example.com',
  otpUri: 'otpauth://totp/Example%3Auser%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=Example&algorithm=SHA1&digits=6&period=30',
  notes: 'personal',
  customFields: [{ name: 'answer', value: 'value', type: 1 }],
  passkeys: [{ credentialId: 'credential-id', keyValue: 'private-key' }],
  importMetadata: { source: 'bitwarden', sourceId: 'source-id' },
  keywords: ['example'],
  createdAt: 123,
};

describe('plaintext exports', () => {
  it('exports active accounts without internal metadata', () => {
    const exported = buildPlaintextExport([account, { ...account, id: 'trashed', deletedAt: 456 }], Date.UTC(2026, 6, 17));
    expect(exported).toMatchObject({
      format: 'o2fa-plaintext-export',
      version: 1,
      exportedAt: '2026-07-17T00:00:00.000Z',
    });
    expect(exported.accounts).toHaveLength(1);
    expect(exported.accounts[0]).not.toHaveProperty('id');
    expect(exported.accounts[0]).not.toHaveProperty('createdAt');
    expect(exported.accounts[0]).toMatchObject({
      customFields: [{ name: 'answer', value: 'value', type: 1 }],
      passkeys: [{ credentialId: 'credential-id', keyValue: 'private-key' }],
      importMetadata: { source: 'bitwarden', sourceId: 'source-id' },
    });
    expect(exported.accounts[0]!.otpauthUri).toContain('otpauth://totp/Example%3Auser%40example.com');
  });

  it('uses a dated JSON filename', () => {
    expect(plaintextExportFilename(Date.UTC(2026, 6, 17))).toBe('o2fa-plaintext-2026-07-17.json');
  });

  it('exports reactive account metadata without cloning the proxies', () => {
    const reactiveAccount: OtpAccount = {
      ...account,
      passkeys: [new Proxy({ credentialId: 'proxied-credential' }, {})],
      importMetadata: new Proxy({ source: 'bitwarden' as const, sourceId: 'proxied-source' }, {}),
    };

    expect(buildPlaintextExport([reactiveAccount]).accounts[0]).toMatchObject({
      passkeys: [{ credentialId: 'proxied-credential' }],
      importMetadata: { source: 'bitwarden', sourceId: 'proxied-source' },
    });
  });
});
