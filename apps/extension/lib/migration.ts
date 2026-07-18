import { decodeBase32, encodeBase32 } from './base32';
import { MigrationPayload as StaticMigrationPayload } from './google-auth-migration.generated.js';
import { parseOtpAuthUri } from './otpauth';
import type { OtpAccount, OtpAlgorithm, ParsedOtpAccount } from './types';

export interface ParsedMigration {
  accounts: ParsedOtpAccount[];
  warnings: string[];
}

interface MigrationAccount {
  secret?: Uint8Array;
  name?: string;
  issuer?: string;
  algorithm?: number;
  digits?: number;
  type?: number;
  counter?: number | { toNumber(): number };
}

interface MigrationPayload {
  otpParameters?: MigrationAccount[];
  batchSize?: number;
  batchIndex?: number;
}

const ALGORITHMS: Record<number, OtpAlgorithm | undefined> = {
  0: 'SHA1',
  1: 'SHA1',
  2: 'SHA256',
  3: 'SHA512',
};

const ALGORITHM_CODES: Record<OtpAlgorithm, number> = {
  SHA1: 1,
  SHA256: 2,
  SHA512: 3,
};

function encodeBase64(value: Uint8Array): string {
  let binary = '';
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function decodeBase64(value: string): Uint8Array {
  const normalized = value.replace(/ /g, '+').replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  try {
    return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
  } catch {
    throw new Error('迁移二维码的数据编码无效');
  }
}

function accountName(name: string, issuer: string): string {
  const trimmed = name.trim();
  const prefix = `${issuer}:`;
  return issuer && trimmed.toLowerCase().startsWith(prefix.toLowerCase())
    ? trimmed.slice(prefix.length).trim()
    : trimmed;
}

export async function parseGoogleMigrationUri(raw: string): Promise<ParsedMigration> {
  const url = new URL(raw.trim());
  if (url.protocol !== 'otpauth-migration:' || url.hostname !== 'offline') {
    throw new Error('不是有效的 Google Authenticator 迁移二维码');
  }
  const data = url.searchParams.get('data');
  if (!data) throw new Error('迁移二维码缺少账户数据');

  let payload: MigrationPayload;
  try {
    payload = StaticMigrationPayload.decode(decodeBase64(data)) as unknown as MigrationPayload;
  } catch {
    throw new Error('无法解析迁移二维码中的账户数据');
  }

  const warnings: string[] = [];
  const accounts: ParsedOtpAccount[] = [];
  let unsupported = 0;
  for (const entry of payload.otpParameters ?? []) {
    const algorithm = ALGORITHMS[entry.algorithm ?? 0];
    const type = entry.type ?? 0;
    if ((type !== 1 && type !== 2) || !algorithm || !entry.secret?.length) {
      unsupported += 1;
      continue;
    }
    const rawName = entry.name?.trim() ?? '';
    const inferredIssuer = rawName.includes(':') ? rawName.slice(0, rawName.indexOf(':')).trim() : '';
    const issuer = entry.issuer?.trim() || inferredIssuer || '未命名服务';
    const account = accountName(rawName, issuer) || '未命名账号';
    const common = {
      issuer,
      account,
      secret: encodeBase32(entry.secret),
      algorithm,
      digits: entry.digits === 2 ? 8 : 6,
    } as const;
    if (type === 1) {
      const counter = typeof entry.counter === 'number' ? entry.counter : entry.counter?.toNumber() ?? 0;
      if (!Number.isSafeInteger(counter) || counter < 0) {
        unsupported += 1;
        continue;
      }
      accounts.push({ ...common, type: 'hotp', counter });
    } else {
      accounts.push({ ...common, type: 'totp', period: 30 });
    }
  }

  if (unsupported) warnings.push(`已跳过 ${unsupported} 个不受支持的账户`);
  const batchSize = payload.batchSize ?? 1;
  if (batchSize > 1) warnings.push(`这是迁移二维码的第 ${(payload.batchIndex ?? 0) + 1}/${batchSize} 批，请继续导入其余二维码`);
  if (!accounts.length) throw new Error(warnings[0] ?? '迁移二维码中没有可导入的 OTP 账户');
  return { accounts, warnings };
}

export function createGoogleMigrationUri(accounts: OtpAccount[]): string {
  if (!accounts.length) throw new Error('迁移二维码至少需要一个账户');
  const payload = StaticMigrationPayload.create({
    otpParameters: accounts.map((account) => {
      const parsed = parseOtpAuthUri(account.otpUri);
      return {
        secret: decodeBase32(parsed.secret),
        name: parsed.account,
        issuer: parsed.issuer,
        algorithm: ALGORITHM_CODES[parsed.algorithm],
        digits: parsed.digits === 8 ? 2 : 1,
        type: parsed.type === 'hotp' ? 1 : 2,
        counter: parsed.type === 'hotp' ? parsed.counter : 0,
      };
    }),
    version: 1,
    batchSize: 1,
    batchIndex: 0,
    batchId: 0,
  });
  const data = encodeBase64(StaticMigrationPayload.encode(payload).finish());
  return `otpauth-migration://offline?data=${encodeURIComponent(data)}`;
}
