import { describe, expect, it } from 'vitest';
import { createGoogleMigrationUri, parseGoogleMigrationUri } from './migration';

describe('Google Authenticator migration', () => {
  it('decodes TOTP accounts from a protobuf migration payload', async () => {
    const data = 'CioKBkhlbGxvIRIRYWxpY2VAZXhhbXBsZS5jb20aB0V4YW1wbGUgASgBMAIQARgBIAAoew==';
    const result = await parseGoogleMigrationUri(`otpauth-migration://offline?data=${encodeURIComponent(data)}`);

    expect(result.warnings).toEqual([]);
    expect(result.accounts).toEqual([{
      issuer: 'Example',
      account: 'alice@example.com',
      secret: 'JBSWY3DPEE',
      algorithm: 'SHA1',
      digits: 6,
      type: 'totp',
      period: 30,
    }]);
  });

  it('rejects malformed migration data', async () => {
    await expect(parseGoogleMigrationUri('otpauth-migration://offline?data=not-valid')).rejects.toThrow('无法解析');
  });

  it('encodes multiple accounts into one Google Authenticator migration URI', async () => {
    const uri = createGoogleMigrationUri([
      {
        id: 'one', issuer: 'Example Login', account: 'alice-login',
        otpUri: 'otpauth://totp/Example%3Aalice%40example.com?secret=JBSWY3DPEE&issuer=Example&algorithm=SHA1&digits=6&period=30',
        notes: '', keywords: [], createdAt: 1,
      },
      {
        id: 'two', issuer: 'Work Login', account: 'bob-login',
        otpUri: 'otpauth://hotp/Work%3Abob%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=Work&algorithm=SHA256&digits=8&counter=17',
        notes: '', keywords: [], createdAt: 2,
      },
    ]);

    expect(uri).toMatch(/^otpauth-migration:\/\/offline\?data=/);
    await expect(parseGoogleMigrationUri(uri)).resolves.toEqual({
      warnings: [],
      accounts: [
        {
          issuer: 'Example', account: 'alice@example.com', secret: 'JBSWY3DPEE',
          type: 'totp', algorithm: 'SHA1', digits: 6, period: 30,
        },
        {
          issuer: 'Work', account: 'bob@example.com', secret: 'JBSWY3DPEHPK3PXP',
          type: 'hotp', algorithm: 'SHA256', digits: 8, counter: 17,
        },
      ],
    });
  });
});
