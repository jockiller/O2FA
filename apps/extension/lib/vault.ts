import { browser } from 'wxt/browser';
import type { OtpAccount } from './types';
import { normalizeBackupProfiles, type BackupProfiles, type BackupProvider, type BackupProviderConfig } from './backup';
import { loadSettings, saveSettings, type LockMode } from './settings';

const VAULT_KEY = 'o2fa.vault';
const SESSION_KEY = 'o2fa.sessionKey';
const REMEMBERED_KEY = 'o2fa.rememberedKey';
const BACKUP_PROFILES_KEY = 'o2fa.backupProfiles';
const ITERATIONS = 600_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export interface VaultRecord {
  version: 1;
  iterations: number;
  salt: string;
  iv: string;
  payload: string;
}

export interface VaultBackupEnvelope {
  format: 'o2fa-vault-backup';
  version: 1;
  exportedAt: number;
  vault: VaultRecord;
}

interface EncryptedPreferencesRecord {
  version: 1;
  iv: string;
  payload: string;
}

function toBase64(value: ArrayBuffer | Uint8Array): string {
  const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): ArrayBuffer {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes.buffer;
}

async function deriveKey(password: string, salt: ArrayBuffer, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt'],
  );
}

async function exportKey(key: CryptoKey): Promise<string> {
  const exported = await crypto.subtle.exportKey('raw', key);
  return toBase64(exported);
}

async function importKey(encoded: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', fromBase64(encoded), 'AES-GCM', true, ['encrypt', 'decrypt']);
}

async function rememberKey(key: CryptoKey, lockMode?: LockMode): Promise<void> {
  const mode = lockMode ?? (await loadSettings()).lockMode;
  const encoded = await exportKey(key);
  await browser.storage.session.set({ [SESSION_KEY]: encoded });
  if (mode === 'never') await browser.storage.local.set({ [REMEMBERED_KEY]: encoded });
}

async function sessionKey(): Promise<CryptoKey | null> {
  const stored = await browser.storage.session.get(SESSION_KEY);
  const encoded = stored[SESSION_KEY];
  if (typeof encoded === 'string') {
    try {
      return await importKey(encoded);
    } catch {
      await browser.storage.session.remove(SESSION_KEY);
    }
  }

  if ((await loadSettings()).lockMode !== 'never') return null;
  const local = await browser.storage.local.get(REMEMBERED_KEY);
  const remembered = local[REMEMBERED_KEY];
  if (typeof remembered !== 'string') return null;
  try {
    const key = await importKey(remembered);
    await browser.storage.session.set({ [SESSION_KEY]: remembered });
    return key;
  } catch {
    await browser.storage.local.remove(REMEMBERED_KEY);
    return null;
  }
}

async function vaultRecord(): Promise<VaultRecord | null> {
  const stored = await browser.storage.local.get(VAULT_KEY);
  const value = stored[VAULT_KEY];
  if (!value || typeof value !== 'object') return null;
  return value as VaultRecord;
}

async function decrypt(record: VaultRecord, key: CryptoKey): Promise<OtpAccount[]> {
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(record.iv) },
      key,
      fromBase64(record.payload),
    );
    return JSON.parse(decoder.decode(plain)) as OtpAccount[];
  } catch {
    throw new Error('密码错误或本地仓库已损坏');
  }
}

async function encrypt(accounts: OtpAccount[], key: CryptoKey, record: VaultRecord): Promise<VaultRecord> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const payload = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(JSON.stringify(accounts)),
  );
  return { ...record, iv: toBase64(iv), payload: toBase64(payload) };
}

async function encryptPreferences(value: unknown, key: CryptoKey): Promise<EncryptedPreferencesRecord> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const payload = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(JSON.stringify(value)),
  );
  return { version: 1, iv: toBase64(iv), payload: toBase64(payload) };
}

async function decryptPreferences(record: EncryptedPreferencesRecord, key: CryptoKey): Promise<unknown> {
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(record.iv) },
      key,
      fromBase64(record.payload),
    );
    return JSON.parse(decoder.decode(plain));
  } catch {
    throw new Error('备份连接配置已损坏');
  }
}

export async function isConfigured(): Promise<boolean> {
  return (await vaultRecord()) !== null;
}

export async function hasSession(): Promise<boolean> {
  return (await sessionKey()) !== null;
}

export async function createVault(password: string, lockMode?: LockMode): Promise<void> {
  if (password.length < 6) throw new Error('主密码至少需要 6 个字符');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(password, salt.buffer, ITERATIONS);
  const base: VaultRecord = {
    version: 1,
    iterations: ITERATIONS,
    salt: toBase64(salt),
    iv: '',
    payload: '',
  };
  await browser.storage.local.set({ [VAULT_KEY]: await encrypt([], key, base) });
  await browser.storage.local.remove(BACKUP_PROFILES_KEY);
  if (lockMode) await saveSettings({ lockMode });
  await rememberKey(key, lockMode);
}

export async function unlockVault(password: string, lockMode?: LockMode): Promise<OtpAccount[]> {
  const record = await vaultRecord();
  if (!record) throw new Error('尚未创建本地仓库');
  const key = await deriveKey(password, fromBase64(record.salt), record.iterations);
  const accounts = await decrypt(record, key);
  if (lockMode) await saveSettings({ lockMode });
  await rememberKey(key, lockMode);
  return accounts;
}

export async function loadAccounts(): Promise<OtpAccount[]> {
  const [record, key] = await Promise.all([vaultRecord(), sessionKey()]);
  if (!record || !key) throw new Error('本地仓库已锁定');
  return decrypt(record, key);
}

export async function saveAccounts(accounts: OtpAccount[]): Promise<void> {
  const [record, key] = await Promise.all([vaultRecord(), sessionKey()]);
  if (!record || !key) throw new Error('本地仓库已锁定');
  await browser.storage.local.set({ [VAULT_KEY]: await encrypt(accounts, key, record) });
}

export async function loadBackupProfiles(): Promise<BackupProfiles> {
  const stored = await browser.storage.local.get(BACKUP_PROFILES_KEY);
  const record = stored[BACKUP_PROFILES_KEY] as EncryptedPreferencesRecord | undefined;
  if (!record) return {};
  const key = await sessionKey();
  if (!key) throw new Error('本地仓库已锁定');
  return normalizeBackupProfiles(await decryptPreferences(record, key));
}

export async function saveBackupProfile(config: BackupProviderConfig): Promise<BackupProfiles> {
  const key = await sessionKey();
  if (!key) throw new Error('本地仓库已锁定');
  const profiles = await loadBackupProfiles();
  profiles[config.provider] = config;
  await browser.storage.local.set({ [BACKUP_PROFILES_KEY]: await encryptPreferences(profiles, key) });
  return profiles;
}

export async function removeBackupProfile(provider: BackupProvider): Promise<BackupProfiles> {
  const key = await sessionKey();
  if (!key) throw new Error('本地仓库已锁定');
  const profiles = await loadBackupProfiles();
  delete profiles[provider];
  await browser.storage.local.set({ [BACKUP_PROFILES_KEY]: await encryptPreferences(profiles, key) });
  return profiles;
}

export async function lockVault(): Promise<void> {
  await Promise.all([
    browser.storage.session.remove(SESSION_KEY),
    browser.storage.local.remove(REMEMBERED_KEY),
  ]);
}

export async function setLockMode(lockMode: LockMode): Promise<void> {
  if (lockMode === 'never') {
    const key = await sessionKey();
    if (!key) throw new Error('请先解锁安全仓库');
    const encoded = await exportKey(key);
    await browser.storage.local.set({ [REMEMBERED_KEY]: encoded });
    await saveSettings({ lockMode });
    return;
  }

  await saveSettings({ lockMode });
  await browser.storage.local.remove(REMEMBERED_KEY);
}

function isBase64(value: unknown): value is string {
  if (typeof value !== 'string' || !value.length) return false;
  try {
    return toBase64(fromBase64(value)) === value;
  } catch {
    return false;
  }
}

function isVaultRecord(value: unknown): value is VaultRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<VaultRecord>;
  if (record.version !== 1 || !Number.isInteger(record.iterations) || (record.iterations ?? 0) <= 0) return false;
  if (!isBase64(record.salt) || !isBase64(record.iv) || !isBase64(record.payload)) return false;
  return fromBase64(record.salt).byteLength >= 16
    && fromBase64(record.iv).byteLength === 12
    && fromBase64(record.payload).byteLength >= 16;
}

export function validateVaultBackup(value: unknown): VaultBackupEnvelope {
  if (!value || typeof value !== 'object') throw new Error('备份文件格式无效');
  const envelope = value as Partial<VaultBackupEnvelope>;
  if (
    envelope.format !== 'o2fa-vault-backup'
    || envelope.version !== 1
    || !Number.isFinite(envelope.exportedAt)
    || !isVaultRecord(envelope.vault)
  ) throw new Error('备份文件格式无效');
  return envelope as VaultBackupEnvelope;
}

export async function exportVaultBackup(): Promise<VaultBackupEnvelope> {
  const vault = await vaultRecord();
  if (!vault) throw new Error('尚未创建本地仓库');
  return {
    format: 'o2fa-vault-backup',
    version: 1,
    exportedAt: Date.now(),
    vault: { ...vault },
  };
}

export async function importVaultBackup(value: unknown, password: string): Promise<OtpAccount[]> {
  const envelope = validateVaultBackup(value);
  const key = await deriveKey(password, fromBase64(envelope.vault.salt), envelope.vault.iterations);
  const accounts = await decrypt(envelope.vault, key);
  await browser.storage.local.set({ [VAULT_KEY]: { ...envelope.vault } });
  await browser.storage.local.remove(BACKUP_PROFILES_KEY);
  await lockVault();
  return accounts;
}
