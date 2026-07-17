export type OtpAlgorithm = 'SHA1' | 'SHA256' | 'SHA512';
export type OtpType = 'totp' | 'hotp';

interface OtpAccountBase {
  id: string;
  issuer: string;
  account: string;
  secret: string;
  algorithm: OtpAlgorithm;
  digits: 6 | 8;
  notes: string;
  keywords: string[];
  createdAt: number;
  deletedAt?: number;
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

type ParsedAccountFields = 'id' | 'createdAt' | 'notes' | 'keywords';
export type ParsedOtpAccount =
  | Omit<TotpAccount, ParsedAccountFields>
  | Omit<HotpAccount, ParsedAccountFields>;
