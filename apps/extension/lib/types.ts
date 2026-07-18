export type OtpAlgorithm = 'SHA1' | 'SHA256' | 'SHA512';
export type OtpType = 'totp' | 'hotp';
export type AccountType = OtpType | 'login';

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

interface VaultAccountBase {
  id: string;
  issuer: string;
  account: string;
  password?: string;
  customFields?: AccountCustomField[];
  passkeys?: Array<{ [key: string]: JsonValue }>;
  importMetadata?: ImportedAccountMetadata;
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
