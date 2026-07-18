import { describe, expect, it } from 'vitest';
import { normalizeStoredAccounts } from './account';
import { parseOtpAuthUri } from './otpauth';

describe('stored OTP account normalization', () => {
  it('upgrades accounts created before OTP types were explicit', () => {
    const [account] = normalizeStoredAccounts([{
      id: 'legacy', issuer: 'Example', account: 'alice', secret: 'JBSWY3DPEHPK3PXP',
      algorithm: 'SHA1', digits: 6, period: 30, notes: '', keywords: [], createdAt: 1,
    }]);
    expect(parseOtpAuthUri(account!.otpUri!)).toMatchObject({ type: 'totp', period: 30 });
    expect(account).not.toHaveProperty('secret');
    expect(account).not.toHaveProperty('type');
  });

  it('preserves a HOTP counter', () => {
    const [account] = normalizeStoredAccounts([{
      id: 'hotp', type: 'hotp', issuer: 'VPN', account: 'alice', secret: 'JBSWY3DPEHPK3PXP',
      algorithm: 'SHA1', digits: 6, counter: 9, notes: '', keywords: [], createdAt: 1,
    }]);
    expect(parseOtpAuthUri(account!.otpUri!)).toMatchObject({ type: 'hotp', counter: 9 });
  });

  it('preserves imported custom-field types, Passkeys, and source metadata', () => {
    const [account] = normalizeStoredAccounts([{
      id: 'imported', type: 'login', issuer: 'Example', account: 'alice', password: 'password',
      notes: 'note', keywords: ['example.com'], createdAt: 1,
      customFields: [{ name: 'Question', value: 'Answer', type: 1 }],
      passkeys: [{ credentialId: 'credential', keyValue: 'private-key', discoverable: true }],
      importMetadata: { source: 'bitwarden', sourceId: 'source-id', favorite: true },
    }]);
    expect(account).toMatchObject({
      customFields: [{ name: 'Question', value: 'Answer', type: 1 }],
      passkeys: [{ credentialId: 'credential', keyValue: 'private-key', discoverable: true }],
      importMetadata: { source: 'bitwarden', sourceId: 'source-id', favorite: true },
    });
  });
});
