import { browser } from 'wxt/browser';
import { DEFAULT_BACKUP_PROVIDER, isBackupProvider, type BackupProvider } from './backup';

export type LockMode = 'browser-restart' | 'never';
export type AppLanguage = 'auto' | 'zh-CN' | 'en';

export interface AppSettings {
  lockMode: LockMode;
  language: AppLanguage;
  backupProvider: BackupProvider;
}

const SETTINGS_KEY = 'o2fa.settings';

export const DEFAULT_SETTINGS: Readonly<AppSettings> = Object.freeze({
  lockMode: 'browser-restart',
  language: 'auto',
  backupProvider: DEFAULT_BACKUP_PROVIDER,
});

function isLockMode(value: unknown): value is LockMode {
  return value === 'browser-restart' || value === 'never';
}

function isLanguage(value: unknown): value is AppLanguage {
  return value === 'auto' || value === 'zh-CN' || value === 'en';
}

function normalizeSettings(value: unknown): AppSettings {
  const stored = value && typeof value === 'object' ? value as Partial<AppSettings> : {};
  return {
    lockMode: isLockMode(stored.lockMode) ? stored.lockMode : DEFAULT_SETTINGS.lockMode,
    language: isLanguage(stored.language) ? stored.language : DEFAULT_SETTINGS.language,
    backupProvider: isBackupProvider(stored.backupProvider) ? stored.backupProvider : DEFAULT_SETTINGS.backupProvider,
  };
}

export async function loadSettings(): Promise<AppSettings> {
  const stored = await browser.storage.local.get(SETTINGS_KEY);
  return normalizeSettings(stored[SETTINGS_KEY]);
}

export async function saveSettings(changes: Partial<AppSettings>): Promise<AppSettings> {
  const current = await loadSettings();
  const settings = normalizeSettings({ ...current, ...changes });
  await browser.storage.local.set({ [SETTINGS_KEY]: settings });
  return settings;
}
