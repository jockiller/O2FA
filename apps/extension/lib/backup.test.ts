import { describe, expect, it } from 'vitest';
import { backupTargetUrl, normalizeBackupConfig, normalizeBackupProfiles, permissionOrigin } from './backup';

describe('backup provider configuration', () => {
  it('normalizes S3 settings and builds path-style URLs', () => {
    const config = normalizeBackupConfig({
      provider: 's3',
      endpoint: 'https://s3.example.com/',
      region: 'eu-west-1',
      bucket: 'private backups',
      objectKey: '/folder/o2fa.json',
      accessKeyId: 'key',
      secretAccessKey: 'secret',
    });
    expect(config?.provider).toBe('s3');
    if (config?.provider !== 's3') throw new Error('Expected S3 config');
    expect(backupTargetUrl(config)).toBe('https://s3.example.com/private%20backups/folder/o2fa.json');
    expect(permissionOrigin(config)).toBe('https://s3.example.com/*');
  });

  it('supports virtual-hosted S3 URLs', () => {
    const config = normalizeBackupConfig({
      provider: 's3', endpoint: 'https://s3.us-east-1.amazonaws.com', region: 'us-east-1',
      bucket: 'o2fa-backups', objectKey: 'o2fa.json', accessKeyId: 'key', secretAccessKey: 'secret', pathStyle: false,
    });
    if (config?.provider !== 's3') throw new Error('Expected S3 config');
    expect(backupTargetUrl(config)).toBe('https://o2fa-backups.s3.us-east-1.amazonaws.com/o2fa.json');
  });

  it('builds encoded WebDAV file URLs and drops invalid profiles', () => {
    const profiles = normalizeBackupProfiles({
      webdav: { provider: 'webdav', url: 'https://dav.example.com/backups/', fileName: 'O2FA backup.json' },
      s3: { provider: 'unknown' },
    });
    expect(profiles.s3).toBeUndefined();
    expect(profiles.webdav?.provider).toBe('webdav');
    if (profiles.webdav?.provider !== 'webdav') throw new Error('Expected WebDAV config');
    expect(backupTargetUrl(profiles.webdav)).toBe('https://dav.example.com/backups/O2FA%20backup.json');
  });
});
