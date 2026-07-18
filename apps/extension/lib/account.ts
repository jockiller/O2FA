import type { HotpAccount, ImportedAccountMetadata, JsonValue, OtpAccount, TotpAccount, VaultAccount } from './types';
import { createOtpAuthUri, parseOtpAuthUri } from './otpauth';

const DEFAULT_PERIOD = 30;

function jsonValue(value: unknown): value is JsonValue {
  if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) return true;
  if (Array.isArray(value)) return value.every(jsonValue);
  return typeof value === 'object' && Object.values(value as Record<string, unknown>).every(jsonValue);
}

function importedMetadata(value: unknown): ImportedAccountMetadata | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const metadata = value as Record<string, unknown>;
  if (metadata.source !== 'bitwarden' && metadata.source !== 'chrome') return undefined;
  if (!jsonValue(metadata)) return undefined;
  return metadata as unknown as ImportedAccountMetadata;
}

export function isHotp(account: VaultAccount): account is HotpAccount {
  return otpType(account) === 'hotp';
}

export function isTotp(account: VaultAccount): account is TotpAccount {
  return otpType(account) === 'totp';
}

export function isOtpAccount(account: VaultAccount): account is OtpAccount {
  return Boolean(account.otpUri);
}

export function otpType(account: VaultAccount): 'totp' | 'hotp' | undefined {
  if (!account.otpUri) return undefined;
  try {
    const type = new URL(account.otpUri).hostname.toLowerCase();
    return type === 'totp' || type === 'hotp' ? type : undefined;
  } catch {
    return undefined;
  }
}

export function normalizeStoredAccounts(value: unknown): VaultAccount[] {
  if (!Array.isArray(value)) throw new Error('invalid-accounts');
  return value.map((entry) => {
    if (!entry || typeof entry !== 'object') throw new Error('invalid-account');
    const account = entry as Record<string, unknown>;
    const { type: legacyType, secret, algorithm, digits, period, counter, ...stored } = account;
    const common = {
      ...stored,
      password: typeof account.password === 'string' ? account.password : '',
      customFields: Array.isArray(account.customFields)
        ? account.customFields.flatMap((field) => {
          if (!field || typeof field !== 'object') return [];
          const candidate = field as Record<string, unknown>;
          if (typeof candidate.name !== 'string' || typeof candidate.value !== 'string') return [];
          return [{
            name: candidate.name,
            value: candidate.value,
            ...(Number.isInteger(candidate.type) ? { type: candidate.type as number } : {}),
          }];
        })
        : [],
      passkeys: Array.isArray(account.passkeys)
        ? account.passkeys.filter((passkey): passkey is { [key: string]: JsonValue } =>
          Boolean(passkey) && typeof passkey === 'object' && !Array.isArray(passkey) && jsonValue(passkey),
        )
        : [],
      importMetadata: importedMetadata(account.importMetadata),
    };
    let otpUri = typeof account.otpUri === 'string' ? account.otpUri.trim() : '';
    const legacyOtpType = legacyType === 'hotp' ? 'hotp' : legacyType === 'totp' || (typeof secret === 'string' && secret) ? 'totp' : undefined;
    if (!otpUri && legacyOtpType) {
      const parsedCommon = {
        issuer: String(account.issuer ?? ''),
        account: String(account.account ?? ''),
        secret: String(secret ?? ''),
        algorithm: algorithm === 'SHA256' || algorithm === 'SHA512' ? algorithm : 'SHA1',
        digits: digits === 8 ? 8 : 6,
      } as const;
      otpUri = createOtpAuthUri(legacyOtpType === 'hotp'
        ? { ...parsedCommon, type: 'hotp', counter: Number.isSafeInteger(Number(counter)) && Number(counter) >= 0 ? Number(counter) : 0 }
        : { ...parsedCommon, type: 'totp', period: Number.isInteger(Number(period)) && Number(period) >= 5 && Number(period) <= 300 ? Number(period) : DEFAULT_PERIOD });
    }
    if (otpUri) parseOtpAuthUri(otpUri);
    return { ...common, otpUri } as unknown as VaultAccount;
  });
}
