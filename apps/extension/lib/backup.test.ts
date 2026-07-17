import { describe, expect, it } from 'vitest';
import {
  backupTargetUrl,
  backupVersionCreatedAt,
  backupVersionFileName,
  normalizeBackupConfig,
  normalizeBackupProfiles,
  permissionOrigin,
} from './backup';

describe('backup provider configuration', () => {
  it('builds encoded WebDAV file URLs and drops unsupported profiles', () => {
    const profiles = normalizeBackupProfiles({
      webdav: { provider: 'webdav', url: 'https://dav.example.com/backups/', fileName: 'O2FA backup.json', autoBackup: true },
      legacy: { provider: 'unsupported' },
    });
    expect('legacy' in profiles).toBe(false);
    expect(profiles.webdav?.provider).toBe('webdav');
    if (profiles.webdav?.provider !== 'webdav') throw new Error('Expected WebDAV config');
    expect(backupTargetUrl(profiles.webdav)).toBe('https://dav.example.com/backups/O2FA%20backup.json');
    expect(profiles.webdav.autoBackup).toBe(true);
  });

  it('rejects unsupported configurations', () => {
    expect(normalizeBackupConfig({ provider: 'unsupported' })).toBeNull();
  });

  it('round-trips version timestamps in remote file names', () => {
    const createdAt = Date.UTC(2026, 6, 17, 8, 26, 31, 245);
    const fileName = backupVersionFileName(createdAt);
    expect(fileName).toBe('o2fa-backup-20260717-082631-245.json');
    expect(backupVersionCreatedAt(fileName)).toBe(createdAt);
    expect(backupVersionCreatedAt('o2fa-backup-v1-20260717-082631-245.json')).toBe(createdAt);
  });

  it('migrates a legacy file path into the backup folder', () => {
    expect(normalizeBackupConfig({
      provider: 'webdav',
      url: 'https://dav.example.com',
      fileName: 'archive/o2fa-backup-v1.json',
    })).toMatchObject({ folder: 'archive', fileName: 'o2fa-backup-v1.json' });
  });
});
