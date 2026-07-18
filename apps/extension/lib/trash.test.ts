import { describe, expect, it } from 'vitest';
import type { OtpAccount } from './types';
import { TRASH_RETENTION_MS, trashDaysRemaining, withoutExpiredTrash } from './trash';

const account: OtpAccount = {
  id: '1', issuer: 'Example', account: 'alice',
  otpUri: 'otpauth://totp/Example%3Aalice?secret=JBSWY3DPEHPK3PXP&issuer=Example', notes: '', keywords: [], createdAt: 1,
};

describe('trash retention', () => {
  it('keeps active and unexpired trashed accounts', () => {
    const now = Date.now();
    const trashed = { ...account, id: '2', deletedAt: now - TRASH_RETENTION_MS + 1 };
    expect(withoutExpiredTrash([account, trashed], now)).toEqual([account, trashed]);
  });

  it('removes an account after seven days', () => {
    const now = Date.now();
    const expired = { ...account, deletedAt: now - TRASH_RETENTION_MS };
    expect(withoutExpiredTrash([expired], now)).toEqual([]);
  });

  it('reports the remaining retention days', () => {
    const now = Date.now();
    expect(trashDaysRemaining({ ...account, deletedAt: now }, now)).toBe(7);
  });
});
