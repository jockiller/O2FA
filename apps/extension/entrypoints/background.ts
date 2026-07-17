import { browser } from 'wxt/browser';
import {
  authorizeGoogleDrive,
  deleteGoogleDriveBackup,
  deleteGoogleDriveBackupFile,
  downloadGoogleDriveBackup,
  downloadGoogleDriveBackupFile,
  getGoogleDriveBackupMetadata,
  listGoogleDriveBackupFiles,
  uploadGoogleDriveBackupFile,
  upsertGoogleDriveBackup,
  type GoogleDriveToken,
} from '../lib/google-drive';
import {
  normalizeBackupConfig,
  backupVersionFileName,
  type BackupMetadata,
  type BackupProvider,
  type BackupProviderConfig,
  type WebDavBackupConfig,
} from '../lib/backup';
import {
  listBackupVersions,
  parseBackupHistory,
  removeBackupVersion,
  selectBackupVersion,
  type BackupHistoryEnvelope,
} from '../lib/backup-history';
import {
  deleteWebDavBackup,
  deleteWebDavBackupFile,
  downloadWebDavBackup,
  downloadWebDavBackupFile,
  ensureWebDavBackupFolder,
  getWebDavBackupMetadata,
  listWebDavBackupFiles,
  uploadWebDavBackup,
  uploadWebDavBackupFile,
} from '../lib/webdav';
import { matchScore, parsePageUrl } from '../lib/url-match';
import {
  exportVaultBackup,
  importVaultBackup,
  loadAccounts,
  loadBackupProfiles,
  removeBackupProfile,
  saveBackupProfile,
} from '../lib/vault';

const MATCH_DOT_COLOR = '#d33f36';
const ACTION_ICON_PATHS = {
  16: '/icons/icon-16.png',
  32: '/icons/icon-32.png',
} as const;
const DRIVE_TOKEN_KEY = 'o2fa.driveToken';
const GOOGLE_CONNECTED_KEY = 'o2fa.googleDriveConnected';
const VAULT_KEY = 'o2fa.vault';
const AUTO_BACKUP_STATUS_KEY = 'o2fa.autoBackupStatus';
const AUTO_BACKUP_DELAY_MS = 800;
const GOOGLE_WEB_CLIENT_ID = import.meta.env.WXT_GOOGLE_WEB_CLIENT_ID?.trim() ?? '';
const GOOGLE_DRIVE_LOG_PREFIX = '[O2FA Google Drive]';
let driveToken: GoogleDriveToken | undefined;
let autoBackupTimer: ReturnType<typeof setTimeout> | undefined;
let autoBackupRunning = false;
let autoBackupQueued = false;
let matchedIconsPromise: Promise<Record<string, ActionImageData>> | undefined;

interface ActionImageData extends ImageData {
  [key: string]: unknown;
}

interface BackupMessage {
  type: 'backup:config:get' | 'backup:status' | 'backup:connect' | 'backup:upload' | 'backup:versions' | 'backup:restore' | 'backup:delete-version' | 'backup:disconnect' | 'backup:auto:set';
  provider?: BackupProvider;
  config?: BackupProviderConfig;
  password?: string;
  versionId?: string;
}

async function googleToken(): Promise<GoogleDriveToken> {
  if (!GOOGLE_WEB_CLIENT_ID) throw Object.assign(new Error('Google OAuth is not configured'), { code: 'google_not_configured' });
  if (!driveToken) {
    const stored = await browser.storage.session.get(DRIVE_TOKEN_KEY);
    const session = stored[DRIVE_TOKEN_KEY];
    if (session && typeof session === 'object') {
      driveToken = session as GoogleDriveToken;
      console.info(GOOGLE_DRIVE_LOG_PREFIX, 'Loaded OAuth token from session storage', {
        scope: driveToken.scope,
        expiresInSeconds: Math.max(0, Math.round((driveToken.expiresAt - Date.now()) / 1000)),
      });
    }
  }
  if (driveToken && driveToken.expiresAt > Date.now() + 30_000) {
    console.info(GOOGLE_DRIVE_LOG_PREFIX, 'Using valid OAuth token from current browser session');
    return driveToken;
  }
  console.info(GOOGLE_DRIVE_LOG_PREFIX, 'No valid OAuth token; starting authorization');
  driveToken = await authorizeGoogleDrive(GOOGLE_WEB_CLIENT_ID);
  await browser.storage.session.set({ [DRIVE_TOKEN_KEY]: driveToken });
  console.info(GOOGLE_DRIVE_LOG_PREFIX, 'OAuth token saved to session storage', { scope: driveToken.scope });
  return driveToken;
}

async function configFor(message: BackupMessage): Promise<BackupProviderConfig> {
  const supplied = normalizeBackupConfig(message.config);
  if (supplied && supplied.provider === message.provider) return supplied;
  if (message.provider === 'google-drive') return { provider: 'google-drive' };
  const stored = message.provider ? (await loadBackupProfiles())[message.provider] : undefined;
  if (!stored) throw Object.assign(new Error('Backup provider is not configured'), { code: 'not_configured' });
  return stored;
}

async function providerMetadata(config: BackupProviderConfig): Promise<BackupMetadata | null> {
  if (config.provider === 'google-drive') return getGoogleDriveBackupMetadata((await googleToken()).accessToken);
  return getWebDavBackupMetadata(config);
}

async function uploadBackup(config: BackupProviderConfig, contents: string): Promise<BackupMetadata> {
  if (config.provider === 'google-drive') return upsertGoogleDriveBackup((await googleToken()).accessToken, contents);
  return uploadWebDavBackup(config, contents);
}

async function downloadBackup(config: BackupProviderConfig): Promise<string> {
  if (config.provider === 'google-drive') return downloadGoogleDriveBackup((await googleToken()).accessToken);
  return downloadWebDavBackup(config);
}

async function deleteBackup(config: BackupProviderConfig): Promise<boolean> {
  if (config.provider === 'google-drive') return deleteGoogleDriveBackup((await googleToken()).accessToken);
  return deleteWebDavBackup(config);
}

async function legacyRemoteBackupHistory(config: BackupProviderConfig): Promise<BackupHistoryEnvelope | undefined> {
  const metadata = await providerMetadata(config);
  if (!metadata) return undefined;
  return parseBackupHistory(JSON.parse(await downloadBackup(config)));
}

async function uploadBackupVersion(config: BackupProviderConfig) {
  const backup = await exportVaultBackup();
  const fileName = backupVersionFileName(backup.exportedAt);
  const metadata = config.provider === 'google-drive'
    ? await uploadGoogleDriveBackupFile((await googleToken()).accessToken, fileName, JSON.stringify(backup))
    : await uploadWebDavBackupFile(config, fileName, JSON.stringify(backup));
  const version = { id: `file:${fileName}`, createdAt: backup.exportedAt };
  return { metadata, version };
}

async function remoteBackupVersions(config: BackupProviderConfig) {
  const files = config.provider === 'google-drive'
    ? await listGoogleDriveBackupFiles((await googleToken()).accessToken)
    : await listWebDavBackupFiles(config);
  const versions = files.map((file) => ({ id: `file:${file.name}`, createdAt: file.createdAt }));
  const legacy = await legacyRemoteBackupHistory(config);
  if (legacy) versions.push(...listBackupVersions(legacy).map((version) => ({
    id: `legacy:${version.id}`,
    createdAt: version.createdAt,
  })));
  return versions.sort((left, right) => right.createdAt - left.createdAt);
}

async function backupForVersion(config: BackupProviderConfig, versionId?: string) {
  const selectedId = versionId ?? (await remoteBackupVersions(config))[0]?.id;
  if (!selectedId) throw Object.assign(new Error('Backup not found'), { code: 'backup_not_found' });
  if (selectedId.startsWith('file:')) {
    const fileName = selectedId.slice('file:'.length);
    const contents = config.provider === 'google-drive'
      ? await downloadGoogleDriveBackupFile((await googleToken()).accessToken, fileName)
      : await downloadWebDavBackupFile(config, fileName);
    return selectBackupVersion(parseBackupHistory(JSON.parse(contents)));
  }
  if (selectedId.startsWith('legacy:')) {
    const history = await legacyRemoteBackupHistory(config);
    if (!history) throw Object.assign(new Error('Backup not found'), { code: 'backup_not_found' });
    return selectBackupVersion(history, selectedId.slice('legacy:'.length));
  }
  throw Object.assign(new Error('Backup not found'), { code: 'backup_not_found' });
}

async function deleteBackupVersion(config: BackupProviderConfig, versionId: string): Promise<void> {
  if (versionId.startsWith('file:')) {
    const fileName = versionId.slice('file:'.length);
    if (config.provider === 'google-drive') await deleteGoogleDriveBackupFile((await googleToken()).accessToken, fileName);
    else await deleteWebDavBackupFile(config, fileName);
    return;
  }
  if (!versionId.startsWith('legacy:')) throw Object.assign(new Error('Backup not found'), { code: 'backup_not_found' });
  const history = await legacyRemoteBackupHistory(config);
  if (!history) throw Object.assign(new Error('Backup not found'), { code: 'backup_not_found' });
  const updated = removeBackupVersion(history, versionId.slice('legacy:'.length));
  if (updated) await uploadBackup(config, JSON.stringify(updated));
  else await deleteBackup(config);
}

async function runAutoBackups(): Promise<void> {
  if (autoBackupRunning) {
    autoBackupQueued = true;
    return;
  }
  autoBackupRunning = true;
  try {
    const profiles = await loadBackupProfiles();
    const targets = [profiles.webdav].filter(
      (config): config is WebDavBackupConfig => Boolean(
        config?.provider === 'webdav' && config.autoBackup,
      ),
    );
    if (!targets.length) return;

    const settled = await Promise.allSettled(targets.map(async (config) => ({
      provider: config.provider,
      ...await uploadBackupVersion(config),
    })));
    const status = Object.fromEntries(settled.map((result, index) => {
      const provider = targets[index]!.provider;
      return result.status === 'fulfilled'
        ? [provider, { ok: true, completedAt: Date.now(), modifiedTime: result.value.metadata.modifiedTime }]
        : [provider, { ok: false, completedAt: Date.now(), error: result.reason instanceof Error ? result.reason.message : 'Automatic backup failed' }];
    }));
    await browser.storage.local.set({ [AUTO_BACKUP_STATUS_KEY]: status });
  } catch {
    // A locked vault or missing profile means there is no usable automatic backup target.
  } finally {
    autoBackupRunning = false;
    if (autoBackupQueued) {
      autoBackupQueued = false;
      scheduleAutoBackup();
    }
  }
}

function scheduleAutoBackup(): void {
  clearTimeout(autoBackupTimer);
  autoBackupTimer = setTimeout(() => void runAutoBackups(), AUTO_BACKUP_DELAY_MS);
}

async function handleBackupMessage(message: BackupMessage) {
  if (message.type === 'backup:config:get') {
    try {
      return { ok: true, profiles: await loadBackupProfiles(), googleConfigured: Boolean(GOOGLE_WEB_CLIENT_ID) };
    } catch {
      return { ok: true, profiles: {}, googleConfigured: Boolean(GOOGLE_WEB_CLIENT_ID), locked: true };
    }
  }
  if (message.type === 'backup:disconnect' && message.provider === 'google-drive') {
    driveToken = undefined;
    await Promise.all([
      browser.storage.session.remove(DRIVE_TOKEN_KEY),
      browser.storage.local.remove(GOOGLE_CONNECTED_KEY),
    ]);
    console.info(GOOGLE_DRIVE_LOG_PREFIX, 'Disconnected and cleared local connection state');
    return { ok: true, connected: false };
  }
  if (message.type === 'backup:status') {
    if (message.provider === 'google-drive') {
      if (!driveToken) {
        const stored = await browser.storage.session.get(DRIVE_TOKEN_KEY);
        const session = stored[DRIVE_TOKEN_KEY];
        if (session && typeof session === 'object') driveToken = session as GoogleDriveToken;
      }
      const storedConnection = await browser.storage.local.get(GOOGLE_CONNECTED_KEY);
      const connected = Boolean(
        GOOGLE_WEB_CLIENT_ID
        && storedConnection[GOOGLE_CONNECTED_KEY] === true,
      );
      console.info(GOOGLE_DRIVE_LOG_PREFIX, 'Connection status checked', {
        googleConfigured: Boolean(GOOGLE_WEB_CLIENT_ID),
        persistedConnection: storedConnection[GOOGLE_CONNECTED_KEY] === true,
        hasValidSessionToken: Boolean(driveToken && driveToken.expiresAt > Date.now()),
        connected,
      });
      return {
        ok: true,
        connected,
        googleConfigured: Boolean(GOOGLE_WEB_CLIENT_ID),
      };
    }
    try {
      const profiles = await loadBackupProfiles();
      return { ok: true, connected: Boolean(message.provider && profiles[message.provider]) };
    } catch {
      return { ok: true, connected: false, locked: true };
    }
  }

  try {
    if (!message.provider) throw Object.assign(new Error('Backup provider is required'), { code: 'not_configured' });
    if (message.type === 'backup:disconnect') {
      await removeBackupProfile(message.provider);
      return { ok: true, connected: false };
    }
    const config = await configFor(message);
    if (message.type === 'backup:auto:set') {
      if (config.provider === 'google-drive') throw Object.assign(new Error('Automatic backup is only available for WebDAV'), { code: 'not_configured' });
      await saveBackupProfile(config);
      const result = config.autoBackup
        ? await uploadBackupVersion(config)
        : undefined;
      return { ok: true, connected: true, metadata: result?.metadata, version: result?.version };
    }
    if (message.type === 'backup:connect') {
      let metadata: BackupMetadata | null;
      if (config.provider === 'google-drive') {
        console.info(GOOGLE_DRIVE_LOG_PREFIX, 'Connection requested; validating Drive API access');
        metadata = await providerMetadata(config);
      } else {
        await ensureWebDavBackupFolder(config);
        await listWebDavBackupFiles(config);
        metadata = await providerMetadata(config);
      }
      if (config.provider !== 'google-drive') await saveBackupProfile(config);
      else {
        await browser.storage.local.set({ [GOOGLE_CONNECTED_KEY]: true });
        console.info(GOOGLE_DRIVE_LOG_PREFIX, 'Drive API validated; connection state saved', {
          existingBackup: Boolean(metadata),
        });
      }
      return { ok: true, connected: true, metadata };
    }
    if (message.type === 'backup:upload') {
      const { metadata, version } = await uploadBackupVersion(config);
      if (config.provider !== 'google-drive') await saveBackupProfile(config);
      else await browser.storage.local.set({ [GOOGLE_CONNECTED_KEY]: true });
      return { ok: true, connected: true, metadata, version };
    }
    if (message.type === 'backup:versions') {
      const versions = await remoteBackupVersions(config);
      if (!versions.length) throw Object.assign(new Error('Backup not found'), { code: 'backup_not_found' });
      return { ok: true, connected: true, versions };
    }
    if (message.type === 'backup:delete-version') {
      if (!message.versionId) throw Object.assign(new Error('Backup version is required'), { code: 'backup_not_found' });
      await deleteBackupVersion(config, message.versionId);
      return {
        ok: true,
        connected: true,
        versions: await remoteBackupVersions(config),
      };
    }
    if (!message.password) throw new Error('Master password is required');
    const accounts = await importVaultBackup(await backupForVersion(config, message.versionId), message.password);
    if (config.provider === 'google-drive') await browser.storage.local.set({ [GOOGLE_CONNECTED_KEY]: true });
    await updateAllBadges();
    return { ok: true, connected: true, restoredAccounts: accounts.length };
  } catch (error) {
    const status = error && typeof error === 'object' && 'status' in error ? Number(error.status) : undefined;
    const code = status === 404
      ? 'backup_not_found'
      : error && typeof error === 'object' && 'code' in error ? String(error.code) : undefined;
    const errorMessage = error instanceof Error ? error.message : 'Google Drive operation failed';
    console.error('[O2FA backup]', {
      operation: message.type,
      provider: message.provider,
      extensionId: browser.runtime.id,
      code,
      status,
      message: errorMessage,
    });
    return {
      ok: false,
      error: errorMessage,
      code,
    };
  }
}

async function createMatchedIcons(): Promise<Record<string, ActionImageData>> {
  const entries = await Promise.all(Object.entries(ACTION_ICON_PATHS).map(async ([sizeText, path]) => {
    const size = Number(sizeText);
    const bitmap = await createImageBitmap(await (await fetch(browser.runtime.getURL(path))).blob());
    const canvas = new OffscreenCanvas(size, size);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Unable to draw matched extension icon');
    context.drawImage(bitmap, 0, 0, size, size);
    bitmap.close();

    const radius = size === 16 ? 2 : 3.25;
    const center = size - radius - 0.5;
    context.beginPath();
    context.arc(center, center, radius, 0, Math.PI * 2);
    context.fillStyle = MATCH_DOT_COLOR;
    context.fill();
    context.lineWidth = size === 16 ? 0.8 : 1.2;
    context.strokeStyle = '#ffffff';
    context.stroke();
    return [sizeText, context.getImageData(0, 0, size, size) as ActionImageData] as const;
  }));
  return Object.fromEntries(entries);
}

function matchedIcons(): Promise<Record<string, ActionImageData>> {
  matchedIconsPromise ??= createMatchedIcons();
  return matchedIconsPromise;
}

async function updateTabBadge(tabId: number, url?: string): Promise<void> {
  let matched = false;
  const page = parsePageUrl(url);

  if (page) {
    try {
      const accounts = await loadAccounts();
      matched = accounts.some((account) => !account.deletedAt && matchScore(account, page) > 0);
    } catch {
      matched = false;
    }
  }

  await browser.action.setBadgeText({ text: '', tabId });
  if (matched) {
    await browser.action.setIcon({ imageData: await matchedIcons(), tabId });
  } else {
    await browser.action.setIcon({ path: ACTION_ICON_PATHS, tabId });
  }
}

async function updateAllBadges(): Promise<void> {
  const tabs = await browser.tabs.query({});
  await Promise.all(tabs.flatMap((tab) => tab.id === undefined ? [] : [updateTabBadge(tab.id, tab.url)]));
}

export default defineBackground(() => {
  browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.url || changeInfo.status === 'complete') void updateTabBadge(tabId, tab.url);
  });

  browser.tabs.onActivated.addListener(async ({ tabId }) => {
    const tab = await browser.tabs.get(tabId);
    await updateTabBadge(tabId, tab.url);
  });

  browser.storage.onChanged.addListener((changes, areaName) => {
    void updateAllBadges();
    if (areaName === 'local' && changes[VAULT_KEY]) scheduleAutoBackup();
  });

  browser.runtime.onMessage.addListener((message: unknown) => {
    if (!message || typeof message !== 'object' || !('type' in message)) return undefined;
    const backupMessage = message as Partial<BackupMessage>;
    if (typeof backupMessage.type !== 'string' || !backupMessage.type.startsWith('backup:')) return undefined;
    return handleBackupMessage(backupMessage as BackupMessage);
  });

  void updateAllBadges();
});
