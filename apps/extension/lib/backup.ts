export type BackupProvider = 'google-drive' | 's3' | 'webdav';

export interface GoogleDriveBackupConfig {
  provider: 'google-drive';
}

export interface S3BackupConfig {
  provider: 's3';
  endpoint: string;
  region: string;
  bucket: string;
  objectKey: string;
  accessKeyId: string;
  secretAccessKey: string;
  pathStyle: boolean;
}

export interface WebDavBackupConfig {
  provider: 'webdav';
  url: string;
  username: string;
  password: string;
  fileName: string;
}

export type BackupProviderConfig = GoogleDriveBackupConfig | S3BackupConfig | WebDavBackupConfig;
export type BackupProfiles = Partial<Record<BackupProvider, BackupProviderConfig>>;

export interface BackupMetadata {
  modifiedTime?: string;
  size?: number;
}

export const DEFAULT_BACKUP_PROVIDER: BackupProvider = 'google-drive';
export const DEFAULT_BACKUP_FILE = 'o2fa-backup-v1.json';

export function isBackupProvider(value: unknown): value is BackupProvider {
  return value === 'google-drive' || value === 's3' || value === 'webdav';
}

function cleanUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
    return url.toString().replace(/\/$/, '');
  } catch {
    return '';
  }
}

function cleanPath(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  return value.trim().replace(/^\/+/, '') || fallback;
}

export function normalizeBackupConfig(value: unknown): BackupProviderConfig | null {
  if (!value || typeof value !== 'object') return null;
  const config = value as Record<string, unknown>;
  if (config.provider === 'google-drive') return { provider: 'google-drive' };
  if (config.provider === 's3') {
    return {
      provider: 's3',
      endpoint: cleanUrl(config.endpoint),
      region: typeof config.region === 'string' ? config.region.trim() || 'us-east-1' : 'us-east-1',
      bucket: typeof config.bucket === 'string' ? config.bucket.trim() : '',
      objectKey: cleanPath(config.objectKey, DEFAULT_BACKUP_FILE),
      accessKeyId: typeof config.accessKeyId === 'string' ? config.accessKeyId.trim() : '',
      secretAccessKey: typeof config.secretAccessKey === 'string' ? config.secretAccessKey.trim() : '',
      pathStyle: config.pathStyle !== false,
    };
  }
  if (config.provider === 'webdav') {
    return {
      provider: 'webdav',
      url: cleanUrl(config.url),
      username: typeof config.username === 'string' ? config.username.trim() : '',
      password: typeof config.password === 'string' ? config.password : '',
      fileName: cleanPath(config.fileName, DEFAULT_BACKUP_FILE),
    };
  }
  return null;
}

export function normalizeBackupProfiles(value: unknown): BackupProfiles {
  if (!value || typeof value !== 'object') return {};
  const stored = value as Record<string, unknown>;
  const profiles: BackupProfiles = {};
  for (const provider of ['google-drive', 's3', 'webdav'] as const) {
    const config = normalizeBackupConfig(stored[provider]);
    if (config?.provider === provider) profiles[provider] = config;
  }
  return profiles;
}

export function backupTargetUrl(config: S3BackupConfig | WebDavBackupConfig): string {
  if (config.provider === 'webdav') {
    if (!config.url) throw new Error('WebDAV URL is required');
    return `${config.url.replace(/\/$/, '')}/${config.fileName.split('/').map(encodeURIComponent).join('/')}`;
  }

  if (!config.endpoint || !config.bucket) throw new Error('S3 endpoint and bucket are required');
  const endpoint = new URL(config.endpoint);
  const key = config.objectKey.split('/').map(encodeURIComponent).join('/');
  if (config.pathStyle) {
    endpoint.pathname = `${endpoint.pathname.replace(/\/$/, '')}/${encodeURIComponent(config.bucket)}/${key}`;
  } else {
    endpoint.hostname = `${config.bucket}.${endpoint.hostname}`;
    endpoint.pathname = `${endpoint.pathname.replace(/\/$/, '')}/${key}`;
  }
  return endpoint.toString();
}

export function permissionOrigin(config: S3BackupConfig | WebDavBackupConfig): string {
  return `${new URL(backupTargetUrl(config)).origin}/*`;
}
