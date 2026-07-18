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
      type: 'totp',
      period: 30,
    });
  });

  it('round trips an account', () => {
    const account: OtpAccount = {
      id: '1', issuer: 'GitHub Login', account: 'alice@example.com',
      otpUri: 'otpauth://totp/GitHub%3Aalice?secret=JBSWY3DPEHPK3PXP&issuer=GitHub&algorithm=SHA256&digits=8&period=60',
      notes: '', keywords: ['github.com'], createdAt: 1,
    };
    expect(parseOtpAuthUri(toOtpAuthUri(account))).toMatchObject({
      issuer: 'GitHub',
      account: 'alice',
      secret: 'JBSWY3DPEHPK3PXP',
      algorithm: 'SHA256',
      digits: 8,
      type: 'totp',
      period: 60,
    });
  });

  it('round trips an HOTP account and its counter', () => {
    const account: OtpAccount = {
      id: '2', issuer: 'VPN', account: 'alice',
      otpUri: 'otpauth://hotp/VPN%3Aalice?secret=JBSWY3DPEHPK3PXP&issuer=VPN&algorithm=SHA1&digits=6&counter=42',
      notes: '', keywords: [], createdAt: 2,
    };
    expect(parseOtpAuthUri(toOtpAuthUri(account))).toMatchObject({
      issuer: 'VPN', account: 'alice', secret: 'JBSWY3DPEHPK3PXP', type: 'hotp', algorithm: 'SHA1', digits: 6, counter: 42,
    });
  });

  it('requires a valid HOTP counter', () => {
    expect(() => parseOtpAuthUri('otpauth://hotp/test?secret=JBSWY3DPEHPK3PXP')).toThrow('HOTP 计数器无效');
  });

  it('preserves the complete source URI including vendor parameters', () => {
    const uri = 'otpauth://totp/Acme%3Aalice?secret=JBSWY3DPEHPK3PXP&issuer=Acme&image=https%3A%2F%2Fexample.com%2Ficon.png';
    expect(parseOtpAuthUri(uri).otpUri).toBe(uri);
  });
});
