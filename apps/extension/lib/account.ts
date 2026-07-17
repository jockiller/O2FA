import type { HotpAccount, OtpAccount, TotpAccount } from './types';

const DEFAULT_PERIOD = 30;

export function isHotp(account: OtpAccount): account is HotpAccount {
  return account.type === 'hotp';
}

export function isTotp(account: OtpAccount): account is TotpAccount {
  return account.type === 'totp';
}

export function normalizeStoredAccounts(value: unknown): OtpAccount[] {
  if (!Array.isArray(value)) throw new Error('invalid-accounts');
  return value.map((entry) => {
    if (!entry || typeof entry !== 'object') throw new Error('invalid-account');
    const account = entry as Record<string, unknown>;
    if (account.type === 'hotp') {
      const counter = Number(account.counter);
      return {
        ...account,
        type: 'hotp',
        counter: Number.isSafeInteger(counter) && counter >= 0 ? counter : 0,
      } as unknown as HotpAccount;
    }
    const period = Number(account.period);
    return {
      ...account,
      type: 'totp',
      period: Number.isInteger(period) && period >= 5 && period <= 300 ? period : DEFAULT_PERIOD,
    } as unknown as TotpAccount;
  });
}
