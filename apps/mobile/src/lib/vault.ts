import { load } from '@tauri-apps/plugin-store';
import { normalizeStoredAccounts } from '../../../extension/lib/account';
import type { VaultAccount } from '../../../extension/lib/types';
import {
  isVaultBackupEnvelope,
  type VaultBackupEnvelope,
  type VaultRecord,
} from '../../../extension/lib/vault-format';

const VAULT_KEY = 'vault';
const REMEMBERED_KEY = 'remembered-unlock-key';
const ITERATIONS = 600_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
let unlockedKey: CryptoKey | null = null;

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

async function store() {
  return load('o2fa-vault.json', { autoSave: true, defaults: {} });
}

async function record(): Promise<VaultRecord | null> {
  return (await (await store()).get<VaultRecord>(VAULT_KEY)) ?? null;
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

async function encrypt(accounts: VaultAccount[], key: CryptoKey, base: Omit<VaultRecord, 'iv' | 'payload'>): Promise<VaultRecord> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const payload = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(JSON.stringify(accounts)));
  return { ...base, iv: toBase64(iv), payload: toBase64(payload) };
}

async function decrypt(value: VaultRecord, key: CryptoKey): Promise<VaultAccount[]> {
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(value.iv) },
      key,
      fromBase64(value.payload),
    );
    return normalizeStoredAccounts(JSON.parse(decoder.decode(plain)));
  } catch {
    throw new Error('invalid-password');
  }
}

export async function isConfigured(): Promise<boolean> {
  return (await record()) !== null;
}

export async function createVault(password: string): Promise<void> {
  if (password.length < 6) throw new Error('password-too-short');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(password, salt.buffer, ITERATIONS);
  const value = await encrypt([], key, { version: 1, iterations: ITERATIONS, salt: toBase64(salt) });
  await (await store()).set(VAULT_KEY, value);
  unlockedKey = key;
}

export async function unlockVault(password: string): Promise<VaultAccount[]> {
  const value = await record();
  if (!value) throw new Error('not-configured');
  const key = await deriveKey(password, fromBase64(value.salt), value.iterations);
  const accounts = await decrypt(value, key);
  unlockedKey = key;
  return accounts;
}

export async function saveAccounts(accounts: VaultAccount[]): Promise<void> {
  const value = await record();
  if (!value || !unlockedKey) throw new Error('vault-locked');
  await (await store()).set(VAULT_KEY, await encrypt(accounts, unlockedKey, {
    version: value.version,
    iterations: value.iterations,
    salt: value.salt,
  }));
}

export async function setRememberedUnlock(enabled: boolean): Promise<void> {
  const vaultStore = await store();
  if (!enabled) {
    await vaultStore.delete(REMEMBERED_KEY);
    return;
  }
  if (!unlockedKey) throw new Error('vault-locked');
  await vaultStore.set(REMEMBERED_KEY, toBase64(await crypto.subtle.exportKey('raw', unlockedKey)));
}

export async function restoreRememberedVault(): Promise<VaultAccount[] | null> {
  const vaultStore = await store();
  const [value, encoded] = await Promise.all([
    vaultStore.get<VaultRecord>(VAULT_KEY),
    vaultStore.get<string>(REMEMBERED_KEY),
  ]);
  if (!value || typeof encoded !== 'string') return null;
  try {
    const key = await crypto.subtle.importKey('raw', fromBase64(encoded), 'AES-GCM', true, ['encrypt', 'decrypt']);
    const accounts = await decrypt(value, key);
    unlockedKey = key;
    return accounts;
  } catch {
    await vaultStore.delete(REMEMBERED_KEY);
    return null;
  }
}

export async function exportEncryptedVault(now = Date.now()): Promise<string> {
  const value = await record();
  if (!value) throw new Error('not-configured');
  return JSON.stringify({
    format: 'o2fa-vault-backup',
    version: 1,
    exportedAt: now,
    vault: value,
  } satisfies VaultBackupEnvelope);
}

export async function importEncryptedVault(contents: string, password: string): Promise<VaultAccount[]> {
  let backup: unknown;
  try {
    backup = JSON.parse(contents) as unknown;
  } catch {
    throw new Error('invalid-backup');
  }
  if (!isVaultBackupEnvelope(backup)) throw new Error('invalid-backup');
  const key = await deriveKey(password, fromBase64(backup.vault.salt), backup.vault.iterations);
  const restoredAccounts = await decrypt(backup.vault, key);
  await (await store()).set(VAULT_KEY, backup.vault);
  unlockedKey = key;
  return restoredAccounts;
}

export function lockVault(): void {
  unlockedKey = null;
}
