import { describe, expect, it } from 'vitest';
import { parseGoogleMigrationUri } from './migration';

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
      period: 30,
    }]);
  });

  it('rejects malformed migration data', async () => {
    await expect(parseGoogleMigrationUri('otpauth-migration://offline?data=not-valid')).rejects.toThrow('无法解析');
  });
});
