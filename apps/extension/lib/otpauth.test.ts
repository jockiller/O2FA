import { describe, expect, it } from 'vitest';
import { parseOtpAuthUri, toOtpAuthUri } from './otpauth';
import type { OtpAccount } from './types';

describe('otpauth URI', () => {
  it('parses a standard TOTP URI', () => {
    expect(parseOtpAuthUri('otpauth://totp/Acme:alice%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=Acme')).toMatchObject({
      issuer: 'Acme',
      account: 'alice@example.com',
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
    });
  });

  it('round trips an account', () => {
    const account: OtpAccount = {
      id: '1', issuer: 'GitHub', account: 'alice', secret: 'JBSWY3DPEHPK3PXP', algorithm: 'SHA256',
      digits: 8, period: 60, notes: '', keywords: ['github.com'], createdAt: 1,
    };
    expect(parseOtpAuthUri(toOtpAuthUri(account))).toEqual({
      issuer: account.issuer,
      account: account.account,
      secret: account.secret,
      algorithm: account.algorithm,
      digits: account.digits,
      period: account.period,
    });
  });

  it('rejects HOTP for the first release', () => {
    expect(() => parseOtpAuthUri('otpauth://hotp/test?secret=JBSWY3DPEHPK3PXP&counter=1')).toThrow('仅支持 TOTP');
  });
});
