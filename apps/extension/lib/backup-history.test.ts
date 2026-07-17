import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: {} }));
import {
  appendBackupVersion,
  createBackupHistory,
  listBackupVersions,
  parseBackupHistory,
  removeBackupVersion,
  selectBackupVersion,
} from './backup-history';
import type { VaultBackupEnvelope } from './vault';

function backup(exportedAt: number, payload = 'AAAAAAAAAAAAAAAAAAAAAA=='): VaultBackupEnvelope {
  return {
    format: 'o2fa-vault-backup',
    version: 1,
    exportedAt,
    vault: {
      version: 1,
      iterations: 600_000,
      salt: 'AAAAAAAAAAAAAAAAAAAAAA==',
      iv: 'AAAAAAAAAAAAAAAA',
      payload,
    },
  };
}

describe('backup version history', () => {
  it('uses the backup date and time as the version id', () => {
    const history = createBackupHistory(backup(Date.UTC(2026, 6, 17, 8, 30, 45)));
    expect(history.versions[0]?.id).toBe('2026-07-17T08:30:45.000Z');
  });

  it('appends versions newest first and selects a requested version', () => {
    const oldBackup = backup(1_700_000_000_000);
    const newBackup = backup(1_800_000_000_000, 'AQEBAQEBAQEBAQEBAQEBAQ==');
    const history = appendBackupVersion(createBackupHistory(oldBackup), newBackup);
    expect(listBackupVersions(history).map((item) => item.createdAt)).toEqual([
      newBackup.exportedAt,
      oldBackup.exportedAt,
    ]);
    expect(selectBackupVersion(history, new Date(oldBackup.exportedAt).toISOString())).toEqual(oldBackup);
  });

  it('reads legacy single-version backups as history', () => {
    const legacy = backup(1_700_000_000_000);
    const history = parseBackupHistory(legacy);
    expect(history.versions).toHaveLength(1);
    expect(selectBackupVersion(history)).toEqual(legacy);
  });

  it('removes one version and returns undefined after removing the last version', () => {
    const oldBackup = backup(1_700_000_000_000);
    const newBackup = backup(1_800_000_000_000, 'AQEBAQEBAQEBAQEBAQEBAQ==');
    const history = appendBackupVersion(createBackupHistory(oldBackup), newBackup);
    const withoutOld = removeBackupVersion(history, new Date(oldBackup.exportedAt).toISOString());
    expect(withoutOld?.versions.map((item) => item.id)).toEqual([new Date(newBackup.exportedAt).toISOString()]);
    expect(removeBackupVersion(withoutOld!, new Date(newBackup.exportedAt).toISOString())).toBeUndefined();
  });
});
