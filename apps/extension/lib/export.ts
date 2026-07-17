import { toOtpAuthUri } from './otpauth';
import { isHotp } from './account';
import type { OtpAccount } from './types';

interface PlaintextExportAccountBase {
  issuer: string;
  account: string;
  secret: string;
  algorithm: OtpAccount['algorithm'];
  digits: OtpAccount['digits'];
  notes: string;
  keywords: string[];
  otpauthUri: string;
}

export type PlaintextExportAccount = PlaintextExportAccountBase & (
  | { type: 'totp'; period: number }
  | { type: 'hotp'; counter: number }
);

export interface PlaintextExport {
  format: 'o2fa-plaintext-export';
  version: 1;
  exportedAt: string;
  accounts: PlaintextExportAccount[];
}

export function buildPlaintextExport(accounts: OtpAccount[], now = Date.now()): PlaintextExport {
  return {
    format: 'o2fa-plaintext-export',
    version: 1,
    exportedAt: new Date(now).toISOString(),
    accounts: accounts.filter((account) => !account.deletedAt).map((account): PlaintextExportAccount => ({
      issuer: account.issuer,
      account: account.account,
      secret: account.secret,
      algorithm: account.algorithm,
      digits: account.digits,
      notes: account.notes,
      keywords: [...account.keywords],
      otpauthUri: toOtpAuthUri(account),
      ...(isHotp(account)
        ? { type: 'hotp' as const, counter: account.counter }
        : { type: 'totp' as const, period: account.period }),
    })),
  };
}

export function plaintextExportFilename(now = Date.now()): string {
  return `o2fa-plaintext-${new Date(now).toISOString().slice(0, 10)}.json`;
}
