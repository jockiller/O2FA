export type OtpAlgorithm = 'SHA1' | 'SHA256' | 'SHA512';
export type OtpType = 'totp' | 'hotp';
export type AccountType = OtpType | 'login';

export interface AccountCustomField {
  name: string;
  value: string;
}

interface VaultAccountBase {
  id: string;
  issuer: string;
  account: string;
  password?: string;
  customFields?: AccountCustomField[];
  notes: string;
  keywords: string[];
  createdAt: number;
  deletedAt?: number;
}

interface OtpAccountBase extends VaultAccountBase {
  secret: string;
  algorithm: OtpAlgorithm;
  digits: 6 | 8;
}

export interface TotpAccount extends OtpAccountBase {
  type: 'totp';
  period: number;
}

export interface HotpAccount extends OtpAccountBase {
  type: 'hotp';
  counter: number;
}

export type OtpAccount = TotpAccount | HotpAccount;

export interface PasswordAccount extends VaultAccountBase {
  type: 'login';
  password: string;
}

export type VaultAccount = OtpAccount | PasswordAccount;

type ParsedAccountFields = 'id' | 'createdAt' | 'password' | 'customFields' | 'notes' | 'keywords';
export type ParsedOtpAccount =
  | Omit<TotpAccount, ParsedAccountFields>
  | Omit<HotpAccount, ParsedAccountFields>;
