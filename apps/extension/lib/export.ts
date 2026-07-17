import { toOtpAuthUri } from './otpauth';
import type { OtpAccount } from './types';

export interface PlaintextExportAccount {
  issuer: string;
  account: string;
  secret: string;
  algorithm: OtpAccount['algorithm'];
  digits: OtpAccount['digits'];
  period: number;
  notes: string;
  keywords: string[];
  otpauthUri: string;
}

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
    accounts: accounts.filter((account) => !account.deletedAt).map((account) => ({
      issuer: account.issuer,
      account: account.account,
      secret: account.secret,
      algorithm: account.algorithm,
      digits: account.digits,
      period: account.period,
      notes: account.notes,
      keywords: [...account.keywords],
      otpauthUri: toOtpAuthUri(account),
    })),
  };
}

export function plaintextExportFilename(now = Date.now()): string {
  return `o2fa-plaintext-${new Date(now).toISOString().slice(0, 10)}.json`;
}
