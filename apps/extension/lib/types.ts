export type OtpAlgorithm = 'SHA1' | 'SHA256' | 'SHA512';
export type OtpType = 'totp' | 'hotp';

export interface AccountCustomField {
  name: string;
  value: string;
  type?: number;
}

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export interface ImportedAccountMetadata {
  source: 'bitwarden' | 'chrome';
  sourceId?: string;
  folderId?: string;
  folderName?: string;
  favorite?: boolean;
  reprompt?: number;
  creationDate?: string;
  revisionDate?: string;
  collectionIds?: string[];
  uris?: Array<{ [key: string]: JsonValue }>;
  passwordHistory?: Array<{ [key: string]: JsonValue }>;
}

export interface VaultAccount {
  id: string;
  issuer: string;
  account: string;
  password?: string;
  otpUri?: string;
  customFields?: AccountCustomField[];
  passkeys?: Array<{ [key: string]: JsonValue }>;
  importMetadata?: ImportedAccountMetadata;
  notes: string;
  keywords: string[];
  createdAt: number;
  deletedAt?: number;
}

export interface OtpAccount extends VaultAccount { otpUri: string }
export type TotpAccount = OtpAccount;
export type HotpAccount = OtpAccount;
export interface PasswordAccount extends VaultAccount { password: string }

interface ParsedOtpAccountBase {
  issuer: string;
  account: string;
  secret: string;
  algorithm: OtpAlgorithm;
  digits: 6 | 8;
  otpUri?: string;
}

export interface ParsedTotpAccount extends ParsedOtpAccountBase {
  type: 'totp';
  period: number;
}

export interface ParsedHotpAccount extends ParsedOtpAccountBase {
  type: 'hotp';
  counter: number;
}

export type ParsedOtpAccount = ParsedTotpAccount | ParsedHotpAccount;
