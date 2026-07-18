import type { HotpAccount, OtpAccount, PasswordAccount, TotpAccount, VaultAccount } from './types';

const DEFAULT_PERIOD = 30;

export function isHotp(account: VaultAccount): account is HotpAccount {
  return account.type === 'hotp';
}

export function isTotp(account: VaultAccount): account is TotpAccount {
  return account.type === 'totp';
}

export function isOtpAccount(account: VaultAccount): account is OtpAccount {
  return account.type === 'totp' || account.type === 'hotp';
}

export function normalizeStoredAccounts(value: unknown): VaultAccount[] {
  if (!Array.isArray(value)) throw new Error('invalid-accounts');
  return value.map((entry) => {
    if (!entry || typeof entry !== 'object') throw new Error('invalid-account');
    const account = entry as Record<string, unknown>;
    const common = {
      ...account,
      password: typeof account.password === 'string' ? account.password : '',
      customFields: Array.isArray(account.customFields)
        ? account.customFields.flatMap((field) => {
          if (!field || typeof field !== 'object') return [];
          const candidate = field as Record<string, unknown>;
          if (typeof candidate.name !== 'string' || typeof candidate.value !== 'string') return [];
          return [{ name: candidate.name, value: candidate.value }];
        })
        : [],
    };
    if (account.type === 'login') {
      return { ...common, type: 'login' } as unknown as PasswordAccount;
    }
    if (account.type === 'hotp') {
      const counter = Number(account.counter);
      return {
        ...common,
        type: 'hotp',
        counter: Number.isSafeInteger(counter) && counter >= 0 ? counter : 0,
      } as unknown as HotpAccount;
    }
    const period = Number(account.period);
    return {
      ...common,
      type: 'totp',
      period: Number.isInteger(period) && period >= 5 && period <= 300 ? period : DEFAULT_PERIOD,
    } as unknown as TotpAccount;
  });
}
