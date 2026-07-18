import { normalizeBase32 } from './base32';
import type { OtpAccount, OtpAlgorithm, OtpType, ParsedOtpAccount } from './types';

export interface ParsedOtpImport {
  accounts: ParsedOtpAccount[];
  warnings: string[];
}

const ALGORITHMS = new Set<OtpAlgorithm>(['SHA1', 'SHA256', 'SHA512']);

export function parseOtpAuthUri(raw: string): ParsedOtpAccount {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error('二维码中没有有效的 otpauth 地址');
  }

  const type = url.hostname.toLowerCase() as OtpType;
  if (url.protocol !== 'otpauth:' || (type !== 'totp' && type !== 'hotp')) throw new Error('二维码中没有有效的 otpauth 地址');

  const label = decodeURIComponent(url.pathname.replace(/^\//, ''));
  const separator = label.indexOf(':');
  const labelIssuer = separator >= 0 ? label.slice(0, separator).trim() : '';
  const account = (separator >= 0 ? label.slice(separator + 1) : label).trim();
  const issuer = (url.searchParams.get('issuer') ?? labelIssuer).trim();
  const secret = normalizeBase32(url.searchParams.get('secret') ?? '');
  const algorithm = (url.searchParams.get('algorithm') ?? 'SHA1').toUpperCase() as OtpAlgorithm;
  const digits = Number(url.searchParams.get('digits') ?? 6);

  if (!secret) throw new Error('二维码缺少 OTP 密钥');
  if (!account) throw new Error('二维码缺少账号名称');
  if (!ALGORITHMS.has(algorithm)) throw new Error(`不支持 ${algorithm} 摘要算法`);
  if (digits !== 6 && digits !== 8) throw new Error('仅支持 6 位或 8 位验证码');
  const common = { issuer: issuer || account, account, secret, algorithm, digits, otpUri: raw.trim() } as const;
  if (type === 'hotp') {
    const counter = Number(url.searchParams.get('counter'));
    if (!url.searchParams.has('counter') || !Number.isSafeInteger(counter) || counter < 0) throw new Error('HOTP 计数器无效');
    return { ...common, type, counter };
  }
  const period = Number(url.searchParams.get('period') ?? 30);
  if (!Number.isInteger(period) || period < 5 || period > 300) throw new Error('验证码周期无效');
  return { ...common, type, period };
}

export function toOtpAuthUri(account: OtpAccount): string {
  return account.otpUri;
}

export function createOtpAuthUri(account: ParsedOtpAccount): string {
  const label = `${account.issuer}:${account.account}`;
  const query = new URLSearchParams({
    secret: normalizeBase32(account.secret),
    issuer: account.issuer,
    algorithm: account.algorithm,
    digits: String(account.digits),
  });
  if (account.type === 'hotp') query.set('counter', String(account.counter));
  else query.set('period', String(account.period));
  return `otpauth://${account.type}/${encodeURIComponent(label)}?${query}`;
}

export function replaceHotpCounter(otpUri: string, counter: number): string {
  const parsed = parseOtpAuthUri(otpUri);
  if (parsed.type !== 'hotp') throw new Error('HOTP 计数器无效');
  const url = new URL(otpUri);
  url.searchParams.set('counter', String(counter));
  return url.toString();
}

export async function parseOtpImport(raw: string): Promise<ParsedOtpImport> {
  const value = raw.trim();
  if (value.startsWith('otpauth-migration://')) {
    return import('./migration').then(({ parseGoogleMigrationUri }) => parseGoogleMigrationUri(value));
  }
  return { accounts: [parseOtpAuthUri(value)], warnings: [] };
}
