import type { OtpAccount } from './types';

export const TRASH_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export function withoutExpiredTrash(accounts: OtpAccount[], now = Date.now()): OtpAccount[] {
  const cutoff = now - TRASH_RETENTION_MS;
  return accounts.filter((account) => !account.deletedAt || account.deletedAt > cutoff);
}

export function trashDaysRemaining(account: OtpAccount, now = Date.now()): number {
  const expiresAt = (account.deletedAt ?? now) + TRASH_RETENTION_MS;
  return Math.max(1, Math.ceil((expiresAt - now) / 86_400_000));
}
