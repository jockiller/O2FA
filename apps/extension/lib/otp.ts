import { decodeBase32 } from './base32';
import { parseOtpAuthUri, replaceHotpCounter } from './otpauth';
import type { HotpAccount, OtpAccount, ParsedHotpAccount, ParsedOtpAccount, ParsedTotpAccount } from './types';

const HASH_NAMES = {
  SHA1: 'SHA-1',
  SHA256: 'SHA-256',
  SHA512: 'SHA-512',
} as const;

type OtpParameters = Pick<ParsedOtpAccount, 'secret' | 'algorithm' | 'digits'>;
type TotpParameters = OtpParameters & Pick<ParsedTotpAccount, 'period'>;
type HotpParameters = OtpParameters & Pick<ParsedHotpAccount, 'counter'>;

async function generateCounterCode(account: OtpParameters, counter: number): Promise<string> {
  const message = new ArrayBuffer(8);
  const view = new DataView(message);
  view.setUint32(0, Math.floor(counter / 0x100000000));
  view.setUint32(4, counter >>> 0);

  const key = await crypto.subtle.importKey(
    'raw',
    decodeBase32(account.secret),
    { name: 'HMAC', hash: HASH_NAMES[account.algorithm] },
    false,
    ['sign'],
  );
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, message));
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary =
    ((digest[offset]! & 0x7f) << 24) |
    ((digest[offset + 1]! & 0xff) << 16) |
    ((digest[offset + 2]! & 0xff) << 8) |
    (digest[offset + 3]! & 0xff);

  return String(binary % 10 ** account.digits).padStart(account.digits, '0');
}

export function generateTotp(
  account: TotpParameters,
  now = Date.now(),
): Promise<string> {
  return generateCounterCode(account, Math.floor(now / 1000 / account.period));
}

export function generateHotp(
  account: HotpParameters,
): Promise<string> {
  return generateCounterCode(account, account.counter);
}

export function generateOtp(account: OtpAccount, now = Date.now()): Promise<string> {
  const parsed = parseOtpAuthUri(account.otpUri);
  return parsed.type === 'hotp' ? generateHotp(parsed) : generateTotp(parsed, now);
}

export function advanceHotp(account: HotpAccount): HotpAccount {
  const parsed = parseOtpAuthUri(account.otpUri);
  if (parsed.type !== 'hotp' || !Number.isSafeInteger(parsed.counter) || parsed.counter < 0 || parsed.counter >= Number.MAX_SAFE_INTEGER) {
    throw new Error('invalid-hotp-counter');
  }
  return { ...account, otpUri: replaceHotpCounter(account.otpUri, parsed.counter + 1) };
}

export function secondsRemaining(period: number, now = Date.now()): number {
  const seconds = Math.floor(now / 1000);
  return period - (seconds % period);
}
