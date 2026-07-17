import { normalizeBase32 } from './base32';
import type { OtpAccount, OtpAlgorithm, ParsedOtpAccount } from './types';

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

  if (url.protocol !== 'otpauth:' || url.hostname.toLowerCase() !== 'totp') {
    throw new Error('第一版仅支持 TOTP 二维码');
  }

  const label = decodeURIComponent(url.pathname.replace(/^\//, ''));
  const separator = label.indexOf(':');
  const labelIssuer = separator >= 0 ? label.slice(0, separator).trim() : '';
  const account = (separator >= 0 ? label.slice(separator + 1) : label).trim();
  const issuer = (url.searchParams.get('issuer') ?? labelIssuer).trim();
  const secret = normalizeBase32(url.searchParams.get('secret') ?? '');
  const algorithm = (url.searchParams.get('algorithm') ?? 'SHA1').toUpperCase() as OtpAlgorithm;
  const digits = Number(url.searchParams.get('digits') ?? 6);
  const period = Number(url.searchParams.get('period') ?? 30);

  if (!secret) throw new Error('二维码缺少 TOTP 密钥');
  if (!account) throw new Error('二维码缺少账号名称');
  if (!ALGORITHMS.has(algorithm)) throw new Error(`不支持 ${algorithm} 摘要算法`);
  if (digits !== 6 && digits !== 8) throw new Error('仅支持 6 位或 8 位验证码');
  if (!Number.isInteger(period) || period < 5 || period > 300) throw new Error('验证码周期无效');

  return { issuer: issuer || account, account, secret, algorithm, digits, period };
}

export function toOtpAuthUri(account: OtpAccount): string {
  const label = `${account.issuer}:${account.account}`;
  const query = new URLSearchParams({
    secret: normalizeBase32(account.secret),
    issuer: account.issuer,
    algorithm: account.algorithm,
    digits: String(account.digits),
    period: String(account.period),
  });
  return `otpauth://totp/${encodeURIComponent(label)}?${query}`;
}

export async function parseOtpImport(raw: string): Promise<ParsedOtpImport> {
  const value = raw.trim();
  if (value.startsWith('otpauth-migration://')) {
    return import('./migration').then(({ parseGoogleMigrationUri }) => parseGoogleMigrationUri(value));
  }
  return { accounts: [parseOtpAuthUri(value)], warnings: [] };
}
