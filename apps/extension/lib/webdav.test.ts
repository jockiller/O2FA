import { afterEach, describe, expect, it, vi } from 'vitest';
import { deleteWebDavBackup, listWebDavBackupFiles, uploadWebDavBackupFile } from './webdav';
import type { WebDavBackupConfig } from './backup';

const config: WebDavBackupConfig = {
  provider: 'webdav',
  url: 'https://dav.example.com/backups',
  username: 'alice',
  password: 'secret',
  folder: '',
  fileName: 'o2fa-backup-v1.json',
  autoBackup: false,
};

afterEach(() => vi.unstubAllGlobals());

describe('WebDAV backup deletion', () => {
  it('deletes the configured backup file', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(deleteWebDavBackup(config)).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://dav.example.com/backups/o2fa-backup-v1.json',
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('treats an already missing backup as deleted', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 404 })));
    await expect(deleteWebDavBackup(config)).resolves.toBe(false);
  });

  it('lists version files from the remote WebDAV directory', async () => {
    const body = `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:">
      <d:response><d:href>/backups/</d:href><d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype></d:prop></d:propstat></d:response>
      <d:response><d:href>/backups/o2fa-backup-20260717-082631-245.json</d:href><d:propstat><d:prop><d:getlastmodified>Fri, 17 Jul 2026 08:26:31 GMT</d:getlastmodified><d:getcontentlength>123</d:getcontentlength></d:prop></d:propstat></d:response>
    </d:multistatus>`;
    const fetchMock = vi.fn().mockResolvedValue(new Response(body, { status: 207 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(listWebDavBackupFiles(config)).resolves.toEqual([expect.objectContaining({
      id: 'o2fa-backup-20260717-082631-245.json',
      createdAt: Date.UTC(2026, 6, 17, 8, 26, 31, 245),
      size: 123,
    })]);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://dav.example.com/backups/',
      expect.objectContaining({ method: 'PROPFIND' }),
    );
  });

  it('creates the configured folder before uploading a version file', async () => {
    const folderConfig = { ...config, url: 'https://dav.example.com/dav', folder: 'backups/o2fa' };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 201 }))
      .mockResolvedValueOnce(new Response(null, { status: 201 }))
      .mockResolvedValueOnce(new Response(null, { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    const fileName = 'o2fa-backup-20260717-082631-245.json';

    await expect(uploadWebDavBackupFile(folderConfig, fileName, '{}')).resolves.toMatchObject({ name: fileName });
    expect(fetchMock.mock.calls.map(([url, init]) => [url, init.method])).toEqual([
      ['https://dav.example.com/dav/backups/', 'MKCOL'],
      ['https://dav.example.com/dav/backups/o2fa/', 'MKCOL'],
      ['https://dav.example.com/dav/backups/o2fa/o2fa-backup-20260717-082631-245.json', 'PUT'],
    ]);
  });
});
