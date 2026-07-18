export type BackupProvider = 'webdav';

export interface WebDavBackupConfig {
  provider: 'webdav';
  url: string;
  username: string;
  password: string;
  folder: string;
  /** Retained internally only for locating backups created before versioned files. */
  fileName: string;
  autoBackup: boolean;
  /** Latest remote version uploaded or restored by this client. */
  lastKnownVersion?: string;
  /** Newest remote backup timestamp accepted or skipped by this client. */
  lastKnownBackupAt?: number;
}

export type BackupProviderConfig = WebDavBackupConfig;
export interface BackupProfiles { webdav?: WebDavBackupConfig }

export interface BackupMetadata {
  modifiedTime?: string;
  size?: number;
}

export interface RemoteBackupFile extends BackupMetadata {
  id: string;
  name: string;
  createdAt: number;
}

export const DEFAULT_BACKUP_PROVIDER: BackupProvider = 'webdav';
export const DEFAULT_BACKUP_FILE = 'o2fa-backup-v1.json';
export const DEFAULT_BACKUP_FOLDER = 'o2fa';
export const VERSIONED_BACKUP_PREFIX = 'o2fa-backup';

export function isBackupProvider(value: unknown): value is BackupProvider {
  return value === 'webdav';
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

function cleanFolder(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/\\/g, '/').split('/')
    .filter((segment) => segment && segment !== '.' && segment !== '..')
    .join('/');
}

export function normalizeBackupConfig(value: unknown): BackupProviderConfig | null {
  if (!value || typeof value !== 'object') return null;
  const config = value as Record<string, unknown>;
  if (config.provider === 'webdav') {
    const legacyPath = cleanPath(config.fileName, DEFAULT_BACKUP_FILE);
    const separator = legacyPath.lastIndexOf('/');
    return {
      provider: 'webdav',
      url: cleanUrl(config.url),
      username: typeof config.username === 'string' ? config.username.trim() : '',
      password: typeof config.password === 'string' ? config.password : '',
      folder: cleanFolder(config.folder) || cleanFolder(separator < 0 ? '' : legacyPath.slice(0, separator)),
      fileName: separator < 0 ? legacyPath : legacyPath.slice(separator + 1),
      autoBackup: config.autoBackup === true,
      ...(typeof config.lastKnownVersion === 'string' && config.lastKnownVersion
        ? { lastKnownVersion: config.lastKnownVersion }
        : {}),
      ...(typeof config.lastKnownBackupAt === 'number' && Number.isFinite(config.lastKnownBackupAt)
        ? { lastKnownBackupAt: config.lastKnownBackupAt }
        : {}),
    };
  }
  return null;
}

export function normalizeBackupProfiles(value: unknown): BackupProfiles {
  if (!value || typeof value !== 'object') return {};
  const stored = value as Record<string, unknown>;
  const profiles: BackupProfiles = {};
  const config = normalizeBackupConfig(stored.webdav);
  if (config) profiles.webdav = config;
  return profiles;
}

export function backupTargetUrl(config: WebDavBackupConfig): string {
  if (!config.url) throw new Error('WebDAV URL is required');
  const path = [config.folder, config.fileName].filter(Boolean).flatMap((part) => part.split('/')).map(encodeURIComponent).join('/');
  return `${config.url.replace(/\/$/, '')}/${path}`;
}

export function backupVersionFileName(createdAt: number): string {
  const date = new Date(createdAt);
  if (!Number.isFinite(date.getTime())) throw new Error('Backup date is invalid');
  const timestamp = date.toISOString()
    .replace(/[-:]/g, '')
    .replace('T', '-')
    .replace('Z', '')
    .replace('.', '-');
  return `${VERSIONED_BACKUP_PREFIX}-${timestamp}.json`;
}

export function backupVersionCreatedAt(fileName: string): number | undefined {
  const match = fileName.match(/^o2fa-backup(?:-v1)?-(\d{8})-(\d{6})-(\d{3})\.json$/i);
  if (!match) return undefined;
  const [, day, time, millis] = match;
  const iso = `${day!.slice(0, 4)}-${day!.slice(4, 6)}-${day!.slice(6, 8)}T${time!.slice(0, 2)}:${time!.slice(2, 4)}:${time!.slice(4, 6)}.${millis}Z`;
  const createdAt = Date.parse(iso);
  return Number.isFinite(createdAt) ? createdAt : undefined;
}

export function backupDirectoryUrl(config: WebDavBackupConfig): string {
  const path = config.folder.split('/').filter(Boolean).map(encodeURIComponent).join('/');
  return `${config.url.replace(/\/$/, '')}/${path}${path ? '/' : ''}`;
}

export function backupVersionTargetUrl(config: WebDavBackupConfig, fileName: string): string {
  if (fileName.includes('/') || fileName.includes('\\')) throw new Error('Backup file name is invalid');
  return `${backupDirectoryUrl(config)}${encodeURIComponent(fileName)}`;
}

export function permissionOrigin(config: WebDavBackupConfig): string {
  return `${new URL(backupTargetUrl(config)).origin}/*`;
}
