import { browser } from 'wxt/browser';
import {
  normalizeBackupConfig,
  backupVersionFileName,
  type BackupMetadata,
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
import { matchScore, parsePageUrl, suggestedKeyword, type PageContext } from '../lib/url-match';
import type { InlineAutofillMessage, InlineAutofillResponse } from '../lib/inline-autofill';
import type { VaultAccount } from '../lib/types';
import { isHotp, isOtpAccount } from '../lib/account';
import { advanceHotp, generateOtp } from '../lib/otp';
import {
  exportVaultBackup,
  importVaultBackup,
  loadAccounts,
  loadBackupProfiles,
  removeBackupProfile,
  saveAccounts,
  saveBackupProfile,
} from '../lib/vault';

const MATCH_DOT_COLOR = '#d33f36';
const ACTION_ICON_PATHS = {
  16: '/icons/icon-16.png',
  32: '/icons/icon-32.png',
} as const;
const VAULT_KEY = 'o2fa.vault';
const SESSION_KEY = 'o2fa.sessionKey';
const AUTO_BACKUP_STATUS_KEY = 'o2fa.autoBackupStatus';
const AUTO_BACKUP_DELAY_MS = 800;
let autoBackupTimer: ReturnType<typeof setTimeout> | undefined;
let autoBackupRunning = false;
let autoBackupQueued = false;
let matchedIconsPromise: Promise<Record<string, ActionImageData>> | undefined;

interface ActionImageData extends ImageData {
  [key: string]: unknown;
}

interface BackupMessage {
  type: 'backup:config:get' | 'backup:status' | 'backup:connect' | 'backup:upload' | 'backup:versions' | 'backup:restore' | 'backup:delete-version' | 'backup:disconnect' | 'backup:auto:set' | 'backup:seen';
  config?: WebDavBackupConfig;
  password?: string;
  versionId?: string;
  seenAt?: number;
}

interface RuntimeMessageSender {
  url?: string;
  tab?: { id?: number; url?: string };
}

interface PendingCredential {
  id: string;
  tabId: number;
  page: PageContext;
  service: string;
  username: string;
  password: string;
  existingAccountId?: string;
  expiresAt: number;
}

const PENDING_CREDENTIAL_TTL_MS = 2 * 60 * 1000;
const pendingCredentials = new Map<number, PendingCredential>();
const pendingCredentialTimers = new Map<number, ReturnType<typeof setTimeout>>();
const stagedUsernames = new Map<number, { page: PageContext; username: string; expiresAt: number }>();
const recentSelections = new Map<number, { page: PageContext; accountId: string; username: string; expiresAt: number }>();

function sameSite(left: PageContext, right: PageContext): boolean {
  const siteKey = (hostname: string) => {
    if (hostname.includes(':') || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)) return hostname;
    const parts = hostname.split('.');
    if (parts.length <= 2) return hostname;
    const secondLevelSuffixes = new Set(['ac', 'co', 'com', 'edu', 'gov', 'net', 'org']);
    const suffixLength = parts.at(-1)?.length === 2 && secondLevelSuffixes.has(parts.at(-2) ?? '') ? 3 : 2;
    return parts.slice(-suffixLength).join('.');
  };
  return siteKey(left.hostname) === siteKey(right.hostname);
}

function validText(value: unknown, maximum: number): value is string {
  return typeof value === 'string' && value.length <= maximum;
}

function deletePendingCredential(tabId: number): void {
  pendingCredentials.delete(tabId);
  clearTimeout(pendingCredentialTimers.get(tabId));
  pendingCredentialTimers.delete(tabId);
}

function setPendingCredential(value: PendingCredential): void {
  deletePendingCredential(value.tabId);
  pendingCredentials.set(value.tabId, value);
  pendingCredentialTimers.set(value.tabId, setTimeout(() => {
    deletePendingCredential(value.tabId);
  }, Math.max(0, value.expiresAt - Date.now())));
}

function clearPendingCredentials(): void {
  [...pendingCredentials.keys()].forEach(deletePendingCredential);
}

function clearExpiredCredentialState(now = Date.now()): void {
  pendingCredentials.forEach((value, tabId) => {
    if (value.expiresAt <= now) deletePendingCredential(tabId);
  });
  stagedUsernames.forEach((value, tabId) => {
    if (value.expiresAt <= now) stagedUsernames.delete(tabId);
  });
  recentSelections.forEach((value, tabId) => {
    if (value.expiresAt <= now) recentSelections.delete(tabId);
  });
}

async function handleInlineAutofillMessage(
  message: InlineAutofillMessage,
  sender: RuntimeMessageSender,
): Promise<InlineAutofillResponse> {
  const page = parsePageUrl(sender.url ?? sender.tab?.url);
  if (!page) return { ok: false, error: 'invalid_page' };
  const tabId = sender.tab?.id;
  clearExpiredCredentialState();

  if (message.type === 'autofill:inline:pending') {
    if (tabId === undefined) return { ok: false, error: 'not_allowed' };
    const pending = pendingCredentials.get(tabId);
    if (!pending || !sameSite(pending.page, page)) return { ok: true, status: 'none' };
    try {
      await loadAccounts();
    } catch {
      deletePendingCredential(tabId);
      return { ok: true, status: 'locked', accounts: [] };
    }
    return {
      ok: true,
      status: 'prompt',
      prompt: {
        id: pending.id,
        action: pending.existingAccountId ? 'update' : 'save',
        service: pending.service,
        username: pending.username,
        password: pending.password,
      },
    };
  }

  if (message.type === 'autofill:inline:dismiss') {
    if (tabId === undefined || !validText(message.promptId, 100)) return { ok: false, error: 'invalid_data' };
    const pending = pendingCredentials.get(tabId);
    if (!pending || pending.id !== message.promptId) return { ok: false, error: 'expired' };
    deletePendingCredential(tabId);
    return { ok: true, status: 'dismissed' };
  }

  let accounts: VaultAccount[];
  try {
    accounts = await loadAccounts();
  } catch {
    return { ok: true, status: 'locked', accounts: [] };
  }

  if (message.type === 'autofill:inline:capture') {
    if (tabId === undefined || !validText(message.service, 160) || !validText(message.username, 512) || !validText(message.password, 4096)) {
      return { ok: false, error: 'invalid_data' };
    }
    const expiresAt = Date.now() + PENDING_CREDENTIAL_TTL_MS;
    if (!message.password) {
      if (message.username.trim()) stagedUsernames.set(tabId, { page, username: message.username.trim(), expiresAt });
      return { ok: true, status: 'staged' };
    }
    const staged = stagedUsernames.get(tabId);
    const recent = recentSelections.get(tabId);
    const stagedUsername = staged && sameSite(staged.page, page) ? staged.username : '';
    const recentSelection = recent && sameSite(recent.page, page) ? recent : undefined;
    const username = message.username.trim() || stagedUsername || recentSelection?.username || '';
    const matchingAccounts = accounts.filter((account) => !account.deletedAt && matchScore(account, page) > 0);
    const existing = matchingAccounts.find((account) => account.account.trim().toLowerCase() === username.toLowerCase())
      ?? matchingAccounts.find((account) => account.id === recentSelection?.accountId);
    if (existing && (existing.password ?? '') === message.password) {
      deletePendingCredential(tabId);
      stagedUsernames.delete(tabId);
      return { ok: true, status: 'none' };
    }
    setPendingCredential({
      id: crypto.randomUUID(),
      tabId,
      page,
      service: message.service.trim() || page.hostname,
      username,
      password: message.password,
      existingAccountId: existing?.id,
      expiresAt,
    });
    stagedUsernames.delete(tabId);
    return { ok: true, status: 'captured' };
  }

  if (message.type === 'autofill:inline:commit') {
    if (tabId === undefined || !validText(message.promptId, 100) || !validText(message.username, 512) || !validText(message.password, 4096) || !message.username.trim()) {
      return { ok: false, error: 'invalid_data' };
    }
    const pending = pendingCredentials.get(tabId);
    if (!pending || pending.id !== message.promptId || !sameSite(pending.page, page)) return { ok: false, error: 'expired' };
    const existing = pending.existingAccountId
      ? accounts.find((account) => account.id === pending.existingAccountId && !account.deletedAt)
      : undefined;
    const updated: VaultAccount[] = existing
      ? accounts.map((account) => account.id === existing.id
        ? { ...account, account: message.username.trim(), password: message.password }
        : account)
      : [...accounts, {
        id: crypto.randomUUID(),
        type: 'login',
        issuer: pending.service,
        account: message.username.trim(),
        password: message.password,
        customFields: [],
        notes: '',
        keywords: [suggestedKeyword(pending.page)].filter(Boolean),
        createdAt: Date.now(),
      }];
    await saveAccounts(updated);
    deletePendingCredential(tabId);
    recentSelections.delete(tabId);
    return { ok: true, status: 'saved' };
  }

  const matching = accounts
    .filter((account) => !account.deletedAt)
    .map((account) => ({ account, score: matchScore(account, page) }))
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score || left.account.issuer.localeCompare(right.account.issuer));

  if (message.type === 'autofill:inline:list') {
    const usable = matching.filter(({ account }) => message.fieldKind === 'otp'
      ? isOtpAccount(account)
      : account.type === 'login' || Boolean(account.password));
    return {
      ok: true,
      status: 'ready',
      accounts: usable.map(({ account }) => ({
        id: account.id,
        issuer: account.issuer,
        username: account.account,
        hasPassword: Boolean(account.password),
        hasOtp: isOtpAccount(account),
      })),
    };
  }

  const selected = matching.find(({ account }) => account.id === message.accountId)?.account;
  if (!selected) return { ok: false, error: 'not_allowed' };
  if (message.fieldKind === 'otp') {
    if (!isOtpAccount(selected)) return { ok: false, error: 'not_allowed' };
    const code = await generateOtp(selected);
    if (isHotp(selected)) {
      await saveAccounts(accounts.map((account) => account.id === selected.id ? advanceHotp(selected) : account));
    }
    return { ok: true, status: 'otp', code };
  }
  if (selected.type !== 'login' && !selected.password) return { ok: false, error: 'not_allowed' };
  if (tabId !== undefined) {
    recentSelections.set(tabId, {
      page,
      accountId: selected.id,
      username: selected.account,
      expiresAt: Date.now() + PENDING_CREDENTIAL_TTL_MS,
    });
  }
  return {
    ok: true,
    status: 'credential',
    username: selected.account,
    password: selected.password ?? '',
  };
}

async function configFor(message: BackupMessage): Promise<WebDavBackupConfig> {
  const supplied = normalizeBackupConfig(message.config);
  if (supplied) return supplied;
  const stored = (await loadBackupProfiles()).webdav;
  if (!stored) throw Object.assign(new Error('Backup provider is not configured'), { code: 'not_configured' });
  return stored;
}

async function providerMetadata(config: WebDavBackupConfig): Promise<BackupMetadata | null> {
  return getWebDavBackupMetadata(config);
}

async function uploadBackup(config: WebDavBackupConfig, contents: string): Promise<BackupMetadata> {
  return uploadWebDavBackup(config, contents);
}

async function downloadBackup(config: WebDavBackupConfig): Promise<string> {
  return downloadWebDavBackup(config);
}

async function deleteBackup(config: WebDavBackupConfig): Promise<boolean> {
  return deleteWebDavBackup(config);
}

async function legacyRemoteBackupHistory(config: WebDavBackupConfig): Promise<BackupHistoryEnvelope | undefined> {
  const metadata = await providerMetadata(config);
  if (!metadata) return undefined;
  return parseBackupHistory(JSON.parse(await downloadBackup(config)));
}

async function uploadBackupVersion(config: WebDavBackupConfig) {
  const backup = await exportVaultBackup();
  const fileName = backupVersionFileName(backup.exportedAt);
  const metadata = await uploadWebDavBackupFile(config, fileName, JSON.stringify(backup));
  const version = { id: `file:${fileName}`, createdAt: backup.exportedAt };
  return { metadata, version };
}

async function remoteBackupVersions(config: WebDavBackupConfig) {
  const files = await listWebDavBackupFiles(config);
  const versions = files.map((file) => ({ id: `file:${file.name}`, createdAt: file.createdAt }));
  const legacy = await legacyRemoteBackupHistory(config);
  if (legacy) versions.push(...listBackupVersions(legacy).map((version) => ({
    id: `legacy:${version.id}`,
    createdAt: version.createdAt,
  })));
  return versions.sort((left, right) => right.createdAt - left.createdAt);
}

async function backupForVersion(config: WebDavBackupConfig, versionId?: string) {
  const selectedId = versionId ?? (await remoteBackupVersions(config))[0]?.id;
  if (!selectedId) throw Object.assign(new Error('Backup not found'), { code: 'backup_not_found' });
  if (selectedId.startsWith('file:')) {
    const fileName = selectedId.slice('file:'.length);
    const contents = await downloadWebDavBackupFile(config, fileName);
    return selectBackupVersion(parseBackupHistory(JSON.parse(contents)));
  }
  if (selectedId.startsWith('legacy:')) {
    const history = await legacyRemoteBackupHistory(config);
    if (!history) throw Object.assign(new Error('Backup not found'), { code: 'backup_not_found' });
    return selectBackupVersion(history, selectedId.slice('legacy:'.length));
  }
  throw Object.assign(new Error('Backup not found'), { code: 'backup_not_found' });
}

async function deleteBackupVersion(config: WebDavBackupConfig, versionId: string): Promise<void> {
  if (versionId.startsWith('file:')) {
    const fileName = versionId.slice('file:'.length);
    await deleteWebDavBackupFile(config, fileName);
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

    const settled = await Promise.allSettled(targets.map(async (config) => {
      const uploaded = await uploadBackupVersion(config);
      await saveBackupProfile({ ...config, lastKnownVersion: uploaded.version.id, lastKnownBackupAt: uploaded.version.createdAt });
      return { provider: config.provider, ...uploaded };
    }));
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
      return { ok: true, profiles: await loadBackupProfiles() };
    } catch {
      return { ok: true, profiles: {}, locked: true };
    }
  }
  if (message.type === 'backup:status') {
    try {
      const profiles = await loadBackupProfiles();
      return { ok: true, connected: Boolean(profiles.webdav) };
    } catch {
      return { ok: true, connected: false, locked: true };
    }
  }

  try {
    if (message.type === 'backup:disconnect') {
      await removeBackupProfile('webdav');
      return { ok: true, connected: false };
    }
    const config = await configFor(message);
    if (message.type === 'backup:auto:set') {
      await saveBackupProfile(config);
      return { ok: true };
    }
    if (message.type === 'backup:seen') {
      if (typeof message.seenAt !== 'number' || !Number.isFinite(message.seenAt)) throw new Error('Backup date is invalid');
      await saveBackupProfile({ ...config, lastKnownBackupAt: Math.max(config.lastKnownBackupAt ?? 0, message.seenAt) });
      return { ok: true };
    }
    if (message.type === 'backup:connect') {
      await ensureWebDavBackupFolder(config);
      await listWebDavBackupFiles(config);
      const metadata = await providerMetadata(config);
      await saveBackupProfile(config);
      return { ok: true, connected: true, metadata };
    }
    if (message.type === 'backup:upload') {
      const { metadata, version } = await uploadBackupVersion(config);
      await saveBackupProfile({ ...config, lastKnownVersion: version.id, lastKnownBackupAt: version.createdAt });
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
      const versions = await remoteBackupVersions(config);
      await saveBackupProfile({
        ...config,
        lastKnownVersion: versions[0]?.id,
        lastKnownBackupAt: Math.max(config.lastKnownBackupAt ?? 0, versions[0]?.createdAt ?? 0),
      });
      return {
        ok: true,
        connected: true,
        versions,
      };
    }
    if (!message.password) throw new Error('Master password is required');
    const versions = await remoteBackupVersions(config);
    const selectedVersion = message.versionId ?? versions[0]?.id;
    if (!selectedVersion) throw Object.assign(new Error('Backup not found'), { code: 'backup_not_found' });
    const selected = versions.find((version) => version.id === selectedVersion);
    const updatedConfig = {
      ...config,
      lastKnownVersion: selectedVersion,
      lastKnownBackupAt: Math.max(config.lastKnownBackupAt ?? 0, selected?.createdAt ?? 0),
    };
    const accounts = await importVaultBackup(
      await backupForVersion(config, selectedVersion),
      message.password,
      updatedConfig,
    );
    await updateAllBadges();
    return { ok: true, connected: true, restoredAccounts: accounts.length };
  } catch (error) {
    const status = error && typeof error === 'object' && 'status' in error ? Number(error.status) : undefined;
    const code = status === 404
      ? 'backup_not_found'
      : error && typeof error === 'object' && 'code' in error ? String(error.code) : undefined;
    const errorMessage = error instanceof Error ? error.message : 'WebDAV operation failed';
    console.error('[O2FA backup]', {
      operation: message.type,
      provider: 'webdav',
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
    try {
      await browser.action.setIcon({ imageData: await matchedIcons(), tabId });
    } catch {
      await browser.action.setIcon({ path: ACTION_ICON_PATHS, tabId });
      await browser.action.setBadgeBackgroundColor({ color: MATCH_DOT_COLOR, tabId });
      await browser.action.setBadgeText({ text: '\u2022', tabId });
    }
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
    if (areaName === 'session' && changes[SESSION_KEY]?.newValue === undefined) {
      clearPendingCredentials();
      stagedUsernames.clear();
      recentSelections.clear();
    }
  });

  browser.runtime.onMessage.addListener((message: unknown, sender: RuntimeMessageSender) => {
    if (!message || typeof message !== 'object' || !('type' in message)) return undefined;
    const messageType = (message as { type?: unknown }).type;
    if (typeof messageType === 'string' && messageType.startsWith('autofill:inline:')) {
      return handleInlineAutofillMessage(message as InlineAutofillMessage, sender);
    }
    const backupMessage = message as Partial<BackupMessage>;
    if (typeof backupMessage.type !== 'string' || !backupMessage.type.startsWith('backup:')) return undefined;
    return handleBackupMessage(backupMessage as BackupMessage);
  });

  browser.tabs.onRemoved.addListener((tabId) => {
    deletePendingCredential(tabId);
    stagedUsernames.delete(tabId);
    recentSelections.delete(tabId);
  });

  void updateAllBadges();
});
