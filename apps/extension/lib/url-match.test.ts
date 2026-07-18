import { describe, expect, it } from 'vitest';
import type { OtpAccount } from './types';
import { matchScore, matchesSearch, parsePageUrl } from './url-match';

const account: OtpAccount = {
  id: '1', issuer: 'Example Cloud', account: 'alice@example.com',
  otpUri: 'otpauth://totp/Example%3Aalice?secret=JBSWY3DPEHPK3PXP&issuer=Example', notes: 'work', keywords: ['example.com'], createdAt: 1,
};

describe('URL matching', () => {
  it('normalizes a page without query or hash data', () => {
    expect(parsePageUrl('https://Accounts.Example.com/login?from=home#verify')).toEqual({
      hostname: 'accounts.example.com',
      path: '/login',
    });
  });

  it('scores a matching parent domain', () => {
    expect(matchScore(account, parsePageUrl('https://accounts.example.com/login'))).toBe(100);
  });

  it('matches all domain keyword terms without requiring a complete domain', () => {
    const gmail = { ...account, issuer: 'Mail', account: 'alice', keywords: ['gmail google'] };
    expect(matchScore(gmail, parsePageUrl('https://gmail.google.com/mail'))).toBe(100);
    expect(matchScore(gmail, parsePageUrl('https://gmail.example.com/mail'))).toBe(0);
  });

  it('matches any one of multiple domain or IP rules', () => {
    const shared = { ...account, issuer: 'Mail', account: 'alice', keywords: ['gmail google', '192.168.1.10'] };
    expect(matchScore(shared, parsePageUrl('https://gmail.google.com/mail'))).toBe(100);
    expect(matchScore(shared, parsePageUrl('http://192.168.1.10/login'))).toBe(100);
    expect(matchScore(shared, parsePageUrl('https://gmail.example.com/mail'))).toBe(0);
  });

  it('matches an IPv4 address exactly', () => {
    const local = { ...account, keywords: ['192.168.1.10'] };
    expect(matchScore(local, parsePageUrl('http://192.168.1.10/login'))).toBe(100);
    expect(matchScore(local, parsePageUrl('http://192.168.1.100/login'))).toBe(0);
  });

  it('normalizes and matches an IPv6 address', () => {
    const local = { ...account, keywords: ['::1'] };
    expect(parsePageUrl('http://[::1]:8080/login')?.hostname).toBe('::1');
    expect(matchScore(local, parsePageUrl('http://[::1]:8080/login'))).toBe(100);
  });

  it('matches individual domain words against account metadata', () => {
    const gmail = { ...account, issuer: 'Gmail', account: 'alice', keywords: [] };
    expect(matchScore(gmail, parsePageUrl('https://gmail.google.com/mail'))).toBe(20);
  });

  it('searches across account metadata', () => {
    expect(matchesSearch(account, 'WORK')).toBe(true);
    expect(matchesSearch(account, 'alice')).toBe(true);
    expect(matchesSearch(account, 'example work')).toBe(true);
    expect(matchesSearch(account, 'missing')).toBe(false);
  });
});
