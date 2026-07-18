import { parseOtpAuthUri } from './otpauth';
import { decodeBase32 } from './base32';
import type {
  AccountCustomField,
  ImportedAccountMetadata,
  JsonValue,
  VaultAccount,
} from './types';

export interface CredentialImportResult {
  accounts: VaultAccount[];
  skipped: number;
  warnings: string[];
}

type JsonObject = { [key: string]: JsonValue };

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isJsonValue(value: unknown): value is JsonValue {
  if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) return true;
  if (Array.isArray(value)) return value.every(isJsonValue);
  return isObject(value) && Object.values(value).every(isJsonValue);
}

function jsonObjects(value: unknown): JsonObject[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is JsonObject => isObject(entry) && isJsonValue(entry))
    : [];
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

function optionalNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function hostKeyword(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed);
    const url = new URL(hasScheme ? trimmed : `https://${trimmed}`);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return trimmed.toLowerCase();
    return url.hostname.toLowerCase().replace(/^www\./, '') || undefined;
  } catch {
    return trimmed.toLowerCase();
  }
}

function keywordsFromUris(uris: JsonObject[]): string[] {
  return [...new Set(uris.flatMap((entry) => {
    const uri = stringValue(entry.uri);
    const keyword = hostKeyword(uri);
    return keyword ? [keyword] : [];
  }))];
}

function customFields(value: unknown): AccountCustomField[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry, index) => {
    if (!isObject(entry)) return [];
    const fieldValue = entry.value;
    if (typeof fieldValue !== 'string') return [];
    const name = typeof entry.name === 'string' && entry.name ? entry.name : `Bitwarden field ${index + 1}`;
    return [{
      name,
      value: fieldValue,
      ...(Number.isInteger(entry.type) ? { type: entry.type as number } : {}),
    }];
  });
}

function stringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const result = value.filter((entry): entry is string => typeof entry === 'string');
  return result.length ? result : undefined;
}

function bitwardenMetadata(
  item: Record<string, unknown>,
  folders: Map<string, string>,
  uris: JsonObject[],
): ImportedAccountMetadata {
  const folderId = optionalString(item.folderId);
  return {
    source: 'bitwarden',
    sourceId: optionalString(item.id),
    folderId,
    folderName: folderId ? folders.get(folderId) : undefined,
    favorite: typeof item.favorite === 'boolean' ? item.favorite : undefined,
    reprompt: optionalNumber(item.reprompt),
    creationDate: optionalString(item.creationDate),
    revisionDate: optionalString(item.revisionDate),
    collectionIds: stringArray(item.collectionIds),
    uris: uris.length ? uris : undefined,
    passwordHistory: jsonObjects(item.passwordHistory),
  };
}

function baseAccount(
  item: Record<string, unknown>,
  login: Record<string, unknown>,
  folders: Map<string, string>,
  now: number,
): VaultAccount {
  const issuer = stringValue(item.name).trim() || 'Imported account';
  const account = stringValue(login.username);
  const uris = jsonObjects(login.uris);
  return {
    id: crypto.randomUUID(),
    issuer,
    account,
    password: stringValue(login.password),
    otpUri: '',
    notes: stringValue(item.notes),
    customFields: customFields(item.fields),
    passkeys: jsonObjects(login.fido2Credentials),
    keywords: keywordsFromUris(uris),
    createdAt: Date.parse(stringValue(item.creationDate)) || now,
    importMetadata: bitwardenMetadata(item, folders, uris),
  };
}

function rawTotpUri(secret: string, issuer: string, account: string): string {
  const label = account ? `${issuer}:${account}` : issuer;
  return `otpauth://totp/${encodeURIComponent(label)}?secret=${encodeURIComponent(secret)}&issuer=${encodeURIComponent(issuer)}`;
}

export function parseBitwardenJson(contents: string, now = Date.now()): CredentialImportResult {
  let root: unknown;
  try {
    root = JSON.parse(contents) as unknown;
  } catch {
    throw new Error('invalid-bitwarden-json');
  }
  if (!isObject(root) || !Array.isArray(root.items)) throw new Error('invalid-bitwarden-json');
  if (root.encrypted === true) throw new Error('encrypted-bitwarden-export');

  const folders = new Map<string, string>();
  if (Array.isArray(root.folders)) {
    for (const folder of root.folders) {
      if (!isObject(folder) || typeof folder.id !== 'string' || typeof folder.name !== 'string') continue;
      folders.set(folder.id, folder.name);
    }
  }

  const accounts: VaultAccount[] = [];
  let skipped = 0;
  let preservedInvalidTotp = 0;
  for (const item of root.items) {
    if (!isObject(item) || item.type !== 1 || !isObject(item.login)) {
      skipped += 1;
      continue;
    }
    const common = baseAccount(item, item.login, folders, now);
    const totp = stringValue(item.login.totp).trim();
    if (!totp) {
      accounts.push(common);
      continue;
    }
    try {
      const parsed = parseOtpAuthUri(totp.startsWith('otpauth://')
        ? totp
        : rawTotpUri(totp, common.issuer, common.account));
      decodeBase32(parsed.secret);
      accounts.push({ ...common, otpUri: totp.startsWith('otpauth://') ? totp : rawTotpUri(totp, common.issuer, common.account) });
    } catch {
      preservedInvalidTotp += 1;
      accounts.push({
        ...common,
        password: common.password ?? '',
        customFields: [...(common.customFields ?? []), { name: 'Bitwarden TOTP', value: totp }],
      });
    }
  }

  if (!accounts.length) throw new Error('no-importable-credentials');
  return {
    accounts,
    skipped,
    warnings: [
      ...(skipped ? [`skipped:${skipped}`] : []),
      ...(preservedInvalidTotp ? [`preserved-invalid-totp:${preservedInvalidTotp}`] : []),
    ],
  };
}

function parseCsvRows(contents: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < contents.length; index += 1) {
    const char = contents[index]!;
    if (quoted) {
      if (char === '"' && contents[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && contents[index + 1] === '\n') index += 1;
      row.push(field);
      if (row.some((value) => value.length)) rows.push(row);
      row = [];
      field = '';
    } else field += char;
  }
  if (quoted) throw new Error('invalid-chrome-csv');
  row.push(field);
  if (row.some((value) => value.length)) rows.push(row);
  return rows;
}

export function parseChromeCsv(contents: string, now = Date.now()): CredentialImportResult {
  const rows = parseCsvRows(contents.replace(/^\uFEFF/, ''));
  const header = rows.shift()?.map((value) => value.trim().toLowerCase());
  if (!header) throw new Error('invalid-chrome-csv');
  const indexes = Object.fromEntries(header.map((name, index) => [name, index]));
  if (!['name', 'url', 'username', 'password'].every((name) => Number.isInteger(indexes[name]))) {
    throw new Error('invalid-chrome-csv');
  }

  let skipped = 0;
  const accounts = rows.flatMap((row): VaultAccount[] => {
    const value = (name: string) => row[indexes[name]!] ?? '';
    const issuer = value('name').trim() || hostKeyword(value('url')) || 'Imported account';
    const account = value('username');
    const password = value('password');
    if (!issuer && !account && !password) {
      skipped += 1;
      return [];
    }
    const keyword = hostKeyword(value('url'));
    return [{
      id: crypto.randomUUID(),
      issuer,
      account,
      password,
      otpUri: '',
      notes: value('note'),
      customFields: [],
      passkeys: [],
      keywords: keyword ? [keyword] : [],
      createdAt: now,
      importMetadata: {
        source: 'chrome',
        uris: value('url') ? [{ uri: value('url') }] : undefined,
      },
    }];
  });
  if (!accounts.length) throw new Error('no-importable-credentials');
  return { accounts, skipped, warnings: skipped ? [`skipped:${skipped}`] : [] };
}
