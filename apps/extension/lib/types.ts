export type OtpAlgorithm = 'SHA1' | 'SHA256' | 'SHA512';

export interface OtpAccount {
  id: string;
  issuer: string;
  account: string;
  secret: string;
  algorithm: OtpAlgorithm;
  digits: 6 | 8;
  period: number;
  notes: string;
  keywords: string[];
  createdAt: number;
  deletedAt?: number;
}

export interface ParsedOtpAccount extends Omit<OtpAccount, 'id' | 'createdAt' | 'notes' | 'keywords'> {}
