import { load } from '@tauri-apps/plugin-store';
import { isLanguagePreference, type LanguagePreference } from '../../../extension/lib/locales';

export type AppLanguage = LanguagePreference;
export type LockMode = 'app-restart' | 'never';

export interface MobileSettings {
  language: AppLanguage;
  lockMode: LockMode;
  biometricEnabled: boolean;
  biometricBackend: '' | 'android-keystore-v1';
  webdavUrl: string;
  webdavFolder: string;
  webdavUsername: string;
  webdavPassword: string;
  webdavAutoBackup: boolean;
  webdavLastKnownBackup: string;
  webdavLastKnownBackupAt: number;
}

const DEFAULT_SETTINGS: MobileSettings = {
  language: 'auto',
  lockMode: 'app-restart',
  biometricEnabled: false,
  biometricBackend: '',
  webdavUrl: '',
  webdavFolder: 'o2fa',
  webdavUsername: '',
  webdavPassword: '',
  webdavAutoBackup: false,
  webdavLastKnownBackup: '',
  webdavLastKnownBackupAt: 0,
};

export async function loadSettings(): Promise<MobileSettings> {
  const store = await load('o2fa-settings.json', { autoSave: true, defaults: {} });
  const value = await store.get<Partial<MobileSettings>>('settings');
  return {
    language: isLanguagePreference(value?.language) ? value.language : 'auto',
    lockMode: value?.lockMode === 'never' ? 'never' : 'app-restart',
    biometricEnabled: value?.biometricEnabled === true,
    biometricBackend: value?.biometricBackend === 'android-keystore-v1' ? 'android-keystore-v1' : '',
    webdavUrl: typeof value?.webdavUrl === 'string' ? value.webdavUrl : '',
    webdavFolder: typeof value?.webdavFolder === 'string' ? value.webdavFolder : 'o2fa',
    webdavUsername: typeof value?.webdavUsername === 'string' ? value.webdavUsername : '',
    webdavPassword: typeof value?.webdavPassword === 'string' ? value.webdavPassword : '',
    webdavAutoBackup: value?.webdavAutoBackup === true,
    webdavLastKnownBackup: typeof value?.webdavLastKnownBackup === 'string' ? value.webdavLastKnownBackup : '',
    webdavLastKnownBackupAt: typeof value?.webdavLastKnownBackupAt === 'number' && Number.isFinite(value.webdavLastKnownBackupAt)
      ? value.webdavLastKnownBackupAt
      : 0,
  };
}

export async function saveSettings(settings: MobileSettings): Promise<void> {
  const store = await load('o2fa-settings.json', { autoSave: true, defaults: {} });
  await store.set('settings', settings);
  await store.save();
}

export { DEFAULT_SETTINGS };
