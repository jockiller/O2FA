import { describe, expect, it } from 'vitest';
import { normalizeStoredAccounts } from './account';

describe('stored OTP account normalization', () => {
  it('upgrades accounts created before OTP types were explicit', () => {
    const [account] = normalizeStoredAccounts([{
      id: 'legacy', issuer: 'Example', account: 'alice', secret: 'JBSWY3DPEHPK3PXP',
      algorithm: 'SHA1', digits: 6, period: 30, notes: '', keywords: [], createdAt: 1,
    }]);
    expect(account).toMatchObject({ type: 'totp', period: 30 });
  });

  it('preserves a HOTP counter', () => {
    const [account] = normalizeStoredAccounts([{
      id: 'hotp', type: 'hotp', issuer: 'VPN', account: 'alice', secret: 'JBSWY3DPEHPK3PXP',
      algorithm: 'SHA1', digits: 6, counter: 9, notes: '', keywords: [], createdAt: 1,
    }]);
    expect(account).toMatchObject({ type: 'hotp', counter: 9 });
  });
});
