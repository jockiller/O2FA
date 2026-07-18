import { toOtpAuthUri } from './otpauth';
import { isHotp, isOtpAccount } from './account';
import type { AccountCustomField, ImportedAccountMetadata, JsonValue, OtpAccount, VaultAccount } from './types';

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
  | { type: 'totp'; secret: string; algorithm: OtpAccount['algorithm']; digits: OtpAccount['digits']; period: number }
  | { type: 'hotp'; secret: string; algorithm: OtpAccount['algorithm']; digits: OtpAccount['digits']; counter: number }
);

export interface PlaintextExport {
  format: 'o2fa-plaintext-export';
  version: 1;
  exportedAt: string;
  accounts: PlaintextExportAccount[];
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
        passkeys: (account.passkeys ?? []).map((passkey) => structuredClone(passkey)),
        ...(account.importMetadata ? { importMetadata: structuredClone(account.importMetadata) } : {}),
        notes: account.notes,
        keywords: [...account.keywords],
      };
      if (!isOtpAccount(account)) return { ...common, type: 'login' };
      const otp = { secret: account.secret, algorithm: account.algorithm, digits: account.digits, otpauthUri: toOtpAuthUri(account) };
      return isHotp(account)
        ? { ...common, ...otp, type: 'hotp', counter: account.counter }
        : { ...common, ...otp, type: 'totp', period: account.period };
    }),
  };
}

export function plaintextExportFilename(now = Date.now()): string {
  return `o2fa-plaintext-${new Date(now).toISOString().slice(0, 10)}.json`;
}
