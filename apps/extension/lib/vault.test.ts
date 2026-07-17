import { beforeEach, describe, expect, it, vi } from 'vitest';

const storage = vi.hoisted(() => {
  const local = new Map<string, unknown>();
  const session = new Map<string, unknown>();

  function area(values: Map<string, unknown>) {
    return {
      async get(key: string) {
        return { [key]: values.get(key) };
      },
      async set(items: Record<string, unknown>) {
        for (const [key, value] of Object.entries(items)) values.set(key, value);
      },
      async remove(key: string) {
        values.delete(key);
      },
    };
  }

  return { local, session, localArea: area(local), sessionArea: area(session) };
});

vi.mock('wxt/browser', () => ({
  browser: {
    storage: {
      local: storage.localArea,
      session: storage.sessionArea,
    },
  },
}));

import { loadSettings } from './settings';
import {
  createVault,
  exportVaultBackup,
  hasSession,
  importVaultBackup,
  loadBackupProfiles,
  loadAccounts,
  lockVault,
  saveBackupProfile,
  setLockMode,
  unlockVault,
  validateVaultBackup,
} from './vault';

describe('vault sessions and backups', () => {
  beforeEach(() => {
    storage.local.clear();
    storage.session.clear();
  });

  it('keeps existing users on browser-restart locking by default', async () => {
    expect(await loadSettings()).toEqual({
      lockMode: 'browser-restart',
      language: 'auto',
    });

    await createVault('correct horse');
    expect(await hasSession()).toBe(true);
    storage.session.clear();
    expect(await hasSession()).toBe(false);
  });

  it('restores a remembered key in never mode but respects manual locking', async () => {
    await createVault('correct horse', 'never');
    storage.session.clear();

    expect(await hasSession()).toBe(true);
    expect(await loadAccounts()).toEqual([]);

    await lockVault();
    storage.session.clear();
    expect(await hasSession()).toBe(false);

    await unlockVault('correct horse');
    storage.session.clear();
    expect(await hasSession()).toBe(true);
  });

  it('switches lock modes without changing the encrypted vault', async () => {
    await createVault('correct horse');
    const original = await exportVaultBackup();

    await setLockMode('never');
    storage.session.clear();
    expect(await hasSession()).toBe(true);

    await setLockMode('browser-restart');
    storage.session.clear();
    expect(await hasSession()).toBe(false);
    expect((await exportVaultBackup()).vault).toEqual(original.vault);
  });

  it('encrypts backup provider credentials with the vault key', async () => {
    await createVault('correct horse');
    const config = {
      provider: 'webdav' as const,
      url: 'https://dav.example.com/backups',
      username: 'alice',
      password: 'webdav-secret',
      folder: 'o2fa',
      fileName: 'o2fa.json',
      autoBackup: true,
    };
    await saveBackupProfile(config);

    const stored = JSON.stringify(storage.local.get('o2fa.backupProfiles'));
    expect(stored).not.toContain('webdav-secret');
    expect((await loadBackupProfiles()).webdav).toEqual(config);

    await lockVault();
    await expect(loadBackupProfiles()).rejects.toThrow('本地仓库已锁定');
  });

  it('validates the backup password before replacing the current vault', async () => {
    await createVault('backup password');
    const backup = await exportVaultBackup();
    validateVaultBackup(backup);

    await createVault('current password');
    const current = await exportVaultBackup();
    await expect(importVaultBackup(backup, 'wrong password')).rejects.toThrow('密码错误');
    expect((await exportVaultBackup()).vault).toEqual(current.vault);

    await importVaultBackup(backup, 'backup password');
    expect(await hasSession()).toBe(false);
    expect((await exportVaultBackup()).vault).toEqual(backup.vault);
  });

  it('rejects malformed backup envelopes', () => {
    expect(() => validateVaultBackup({ format: 'o2fa-vault-backup', version: 1 })).toThrow('备份文件格式无效');
    expect(() => validateVaultBackup({
      format: 'o2fa-encrypted-vault',
      version: 1,
      exportedAt: new Date().toISOString(),
      vault: {},
    })).toThrow('备份文件格式无效');
  });
});
