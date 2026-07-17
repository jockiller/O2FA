import { browser } from 'wxt/browser';
import {
  authorizeGoogleDrive,
  downloadGoogleDriveBackup,
  getGoogleDriveBackupMetadata,
  removeCachedGoogleDriveToken,
  upsertGoogleDriveBackup,
  type GoogleDriveToken,
} from '../lib/google-drive';
import {
  normalizeBackupConfig,
  type BackupMetadata,
  type BackupProvider,
  type BackupProviderConfig,
} from '../lib/backup';
import { downloadS3Backup, getS3BackupMetadata, uploadS3Backup } from '../lib/s3';
import { downloadWebDavBackup, getWebDavBackupMetadata, uploadWebDavBackup } from '../lib/webdav';
import { matchScore, parsePageUrl } from '../lib/url-match';
import {
  exportVaultBackup,
  importVaultBackup,
  loadAccounts,
  loadBackupProfiles,
  removeBackupProfile,
  saveBackupProfile,
} from '../lib/vault';

const BADGE_COLOR = '#d33f36';
const DRIVE_TOKEN_KEY = 'o2fa.driveToken';
const GOOGLE_CLIENT_ID = import.meta.env.WXT_GOOGLE_CLIENT_ID?.trim() ?? '';
let driveToken: GoogleDriveToken | undefined;

interface BackupMessage {
  type: 'backup:config:get' | 'backup:status' | 'backup:connect' | 'backup:upload' | 'backup:restore' | 'backup:disconnect';
  provider?: BackupProvider;
  config?: BackupProviderConfig;
  password?: string;
}

async function googleToken(): Promise<GoogleDriveToken> {
  if (!GOOGLE_CLIENT_ID) throw Object.assign(new Error('Google OAuth is not configured'), { code: 'google_not_configured' });
  if (!driveToken) {
    const stored = await browser.storage.session.get(DRIVE_TOKEN_KEY);
    const session = stored[DRIVE_TOKEN_KEY];
    if (session && typeof session === 'object') driveToken = session as GoogleDriveToken;
  }
  if (driveToken && driveToken.expiresAt > Date.now() + 30_000) return driveToken;
  driveToken = await authorizeGoogleDrive(GOOGLE_CLIENT_ID);
  await browser.storage.session.set({ [DRIVE_TOKEN_KEY]: driveToken });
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
  if (config.provider === 's3') return getS3BackupMetadata(config);
  return getWebDavBackupMetadata(config);
}

async function uploadBackup(config: BackupProviderConfig, contents: string): Promise<BackupMetadata> {
  if (config.provider === 'google-drive') return upsertGoogleDriveBackup((await googleToken()).accessToken, contents);
  if (config.provider === 's3') return uploadS3Backup(config, contents);
  return uploadWebDavBackup(config, contents);
}

async function downloadBackup(config: BackupProviderConfig): Promise<string> {
  if (config.provider === 'google-drive') return downloadGoogleDriveBackup((await googleToken()).accessToken);
  if (config.provider === 's3') return downloadS3Backup(config);
  return downloadWebDavBackup(config);
}

async function handleBackupMessage(message: BackupMessage) {
  if (message.type === 'backup:config:get') {
    try {
      return { ok: true, profiles: await loadBackupProfiles(), googleConfigured: Boolean(GOOGLE_CLIENT_ID) };
    } catch {
      return { ok: true, profiles: {}, googleConfigured: Boolean(GOOGLE_CLIENT_ID), locked: true };
    }
  }
  if (message.type === 'backup:disconnect' && message.provider === 'google-drive') {
    if (driveToken) await removeCachedGoogleDriveToken(driveToken.accessToken);
    driveToken = undefined;
    await browser.storage.session.remove(DRIVE_TOKEN_KEY);
    return { ok: true, connected: false };
  }
  if (message.type === 'backup:status') {
    if (message.provider === 'google-drive') {
      if (!driveToken) {
        const stored = await browser.storage.session.get(DRIVE_TOKEN_KEY);
        const session = stored[DRIVE_TOKEN_KEY];
        if (session && typeof session === 'object') driveToken = session as GoogleDriveToken;
      }
      return {
        ok: true,
        connected: Boolean(GOOGLE_CLIENT_ID && driveToken && driveToken.expiresAt > Date.now()),
        googleConfigured: Boolean(GOOGLE_CLIENT_ID),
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
    if (message.type === 'backup:connect') {
      const metadata = await providerMetadata(config);
      if (config.provider !== 'google-drive') await saveBackupProfile(config);
      return { ok: true, connected: true, metadata };
    }
    if (message.type === 'backup:upload') {
      const backup = await exportVaultBackup();
      const metadata = await uploadBackup(config, JSON.stringify(backup));
      if (config.provider !== 'google-drive') await saveBackupProfile(config);
      return { ok: true, connected: true, metadata };
    }
    if (!message.password) throw new Error('Master password is required');
    const raw = await downloadBackup(config);
    const accounts = await importVaultBackup(JSON.parse(raw), message.password);
    await updateAllBadges();
    return { ok: true, connected: true, restoredAccounts: accounts.length };
  } catch (error) {
    const status = error && typeof error === 'object' && 'status' in error ? Number(error.status) : undefined;
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Google Drive operation failed',
      code: status === 404
        ? 'backup_not_found'
        : error && typeof error === 'object' && 'code' in error ? String(error.code) : undefined,
    };
  }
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

  await browser.action.setBadgeBackgroundColor({ color: BADGE_COLOR, tabId });
  await browser.action.setBadgeText({ text: matched ? ' ' : '', tabId });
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

  browser.storage.onChanged.addListener(() => {
    void updateAllBadges();
  });

  browser.runtime.onMessage.addListener((message: unknown) => {
    if (!message || typeof message !== 'object' || !('type' in message)) return undefined;
    const backupMessage = message as Partial<BackupMessage>;
    if (typeof backupMessage.type !== 'string' || !backupMessage.type.startsWith('backup:')) return undefined;
    return handleBackupMessage(backupMessage as BackupMessage);
  });

  void updateAllBadges();
});
