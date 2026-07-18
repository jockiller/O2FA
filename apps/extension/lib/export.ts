import { parseOtpAuthUri } from './otpauth';
import { isOtpAccount } from './account';
import type { AccountCustomField, ImportedAccountMetadata, JsonValue, OtpAlgorithm, VaultAccount } from './types';

interface PlaintextExportAccountBase {
  issuer: string;
  account: string;
  password: string;
  customFields: AccountCustomField[];
  passkeys: Array<{ [key: string]: JsonValue }>;
  importMetadata?: ImportedAccountMetadata;
  notes: string;
  keywords: string[];
  otpauthUri?: string;
}

export type PlaintextExportAccount = PlaintextExportAccountBase & (
  | { type: 'login' }
  | { type: 'totp'; secret: string; algorithm: OtpAlgorithm; digits: 6 | 8; period: number }
  | { type: 'hotp'; secret: string; algorithm: OtpAlgorithm; digits: 6 | 8; counter: number }
);

export interface PlaintextExport {
  format: 'o2fa-plaintext-export';
  version: 1;
  exportedAt: string;
  accounts: PlaintextExportAccount[];
}

function cloneJsonValue(value: JsonValue): JsonValue {
  if (Array.isArray(value)) return value.map(cloneJsonValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneJsonValue(item)]));
  }
  return value;
}

export function buildPlaintextExport(accounts: VaultAccount[], now = Date.now()): PlaintextExport {
  return {
    format: 'o2fa-plaintext-export',
    version: 1,
    exportedAt: new Date(now).toISOString(),
    accounts: accounts.filter((account) => !account.deletedAt).map((account): PlaintextExportAccount => {
      const common = {
        issuer: account.issuer,
        account: account.account,
        password: account.password ?? '',
        customFields: (account.customFields ?? []).map((field) => ({ ...field })),
        passkeys: (account.passkeys ?? []).map((passkey) => cloneJsonValue(passkey) as { [key: string]: JsonValue }),
        ...(account.importMetadata ? {
          importMetadata: cloneJsonValue(account.importMetadata as unknown as JsonValue) as unknown as ImportedAccountMetadata,
        } : {}),
        notes: account.notes,
        keywords: [...account.keywords],
      };
      if (!isOtpAccount(account)) return { ...common, type: 'login' };
      const parsed = parseOtpAuthUri(account.otpUri);
      const otp = { secret: parsed.secret, algorithm: parsed.algorithm, digits: parsed.digits, otpauthUri: account.otpUri };
      return parsed.type === 'hotp'
        ? { ...common, ...otp, type: 'hotp', counter: parsed.counter }
        : { ...common, ...otp, type: 'totp', period: parsed.period };
    }),
  };
}

export function plaintextExportFilename(now = Date.now()): string {
  return `o2fa-plaintext-${new Date(now).toISOString().slice(0, 10)}.json`;
}
