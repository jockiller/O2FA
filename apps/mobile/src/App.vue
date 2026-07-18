<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import {
  AlertTriangle, ArrowLeft, Camera, Check, Clipboard, Cloud, Dices, Download, ExternalLink, Eye, EyeOff, FileImage, Fingerprint,
  Github, Info, KeyRound, Languages, Lock, Pencil, Plus, QrCode, RefreshCw, Search, Settings, ShieldCheck,
  Star, Trash2, Undo2, Upload, X,
} from 'lucide-vue-next';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { getVersion, onBackButtonPress } from '@tauri-apps/api/app';
import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { normalizeBase32 } from '../../extension/lib/base32';
import { isHotp, isOtpAccount } from '../../extension/lib/account';
import { LANGUAGE_OPTIONS } from '../../extension/lib/locales';
import { backupVersionFileName, type RemoteBackupFile, type WebDavBackupConfig } from '../../extension/lib/backup';
import { buildPlaintextExport, plaintextExportFilename } from '../../extension/lib/export';
import { createGoogleMigrationUri } from '../../extension/lib/migration';
import { parseOtpImport } from '../../extension/lib/otpauth';
import { advanceHotp, generateOtp, secondsRemaining } from '../../extension/lib/otp';
import { createQrDataUrl, decodeQrImage } from '../../extension/lib/qr';
import {
  DEFAULT_PASSPHRASE_OPTIONS, DEFAULT_PASSWORD_OPTIONS, DEFAULT_USERNAME_OPTIONS,
  generatePassphrase, generatePassword, generateUsername,
} from '../../extension/lib/password-generator';
import { trashDaysRemaining, withoutExpiredTrash } from '../../extension/lib/trash';
import type { AccountCustomField, AccountType, OtpAccount, ParsedOtpAccount, VaultAccount } from '../../extension/lib/types';
import {
  deleteWebDavBackupFile, downloadWebDavBackupFile, listWebDavBackupFiles, setWebDavFetch, uploadWebDavBackupFile,
} from '../../extension/lib/webdav';
import {
  biometricAvailable, biometricPassword, disableBiometric, enableBiometric,
} from './lib/biometric';
import { resolveLocale, translate, type MessageKey } from './lib/i18n';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type LockMode, type MobileSettings } from './lib/settings';
import {
  createVault, exportEncryptedVault, importEncryptedVault, isConfigured, lockVault, restoreRememberedVault,
  saveAccounts, setRememberedUnlock, unlockVault,
} from './lib/vault';

type Phase = 'boot' | 'setup' | 'locked' | 'ready';
type View = 'list' | 'account' | 'trash';
type PrimaryTab = 'vault' | 'generator' | 'settings';
const APP_LOG_PREFIX = '[O2FA mobile]';
const GITHUB_LATEST_RELEASE_API = 'https://api.github.com/repos/jockiller/O2FA/releases/latest';
const GITHUB_LATEST_RELEASE_URL = 'https://github.com/jockiller/O2FA/releases/latest';

function logError(error: unknown) {
  return error instanceof Error
    ? { name: error.name, message: error.message }
    : { error: String(error) };
}

function logUrl(value: string): string {
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}`;
  } catch {
    return '<invalid-url>';
  }
}

interface NativeHttpResponse {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: string;
}

interface AvailableUpdate {
  version: string;
  name: string;
}

interface PendingAutofillRequest {
  requestId: string;
  webDomain: string;
  packageName: string;
  createdAt: number;
}

async function nativeWebDavFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const headers = Object.fromEntries(new Headers(init?.headers).entries());
  const body = typeof init?.body === 'string' ? init.body : undefined;
  const result = await invoke<NativeHttpResponse>('native_http_request', {
    request: { method: init?.method ?? 'GET', url, headers, body },
  });
  const responseBody = [101, 204, 205, 304].includes(result.status) ? null : result.body;
  return new Response(responseBody, {
    status: result.status,
    statusText: result.statusText,
    headers: result.headers,
  });
}

setWebDavFetch(nativeWebDavFetch);

const phase = ref<Phase>('boot');
const view = ref<View>('list');
const primaryTab = ref<PrimaryTab>('vault');
const appVersion = ref('');
const settings = ref<MobileSettings>({ ...DEFAULT_SETTINGS });
const accounts = ref<VaultAccount[]>([]);
const codes = ref<Record<string, string>>({});
const tick = ref(Date.now());
const search = ref('');
const password = ref('');
const passwordConfirm = ref('');
const editingId = ref<string>();
const authBusy = ref(false);
const importBusy = ref(false);
const biometricBusy = ref(false);
const biometricReady = ref(false);
const biometricPasswordInput = ref('');
const showBiometricPassword = ref(false);
const deleting = ref<VaultAccount>();
const toast = ref('');
const toastError = ref(false);
const imageInput = ref<HTMLInputElement>();
const pendingImport = ref<ParsedOtpAccount[]>([]);
const importWarnings = ref<string[]>([]);
const remoteBackups = ref<RemoteBackupFile[]>([]);
const backupBusy = ref(false);
const updateBusy = ref(false);
const availableUpdate = ref<AvailableUpdate>();
const restoreBackup = ref<RemoteBackupFile>();
const deleteBackup = ref<RemoteBackupFile>();
const restorePassword = ref('');
const automaticBackupPrompt = ref(false);
const showPlaintextWarning = ref(false);
const showAbout = ref(false);
const exportQr = ref('');
const passwordVisible = ref(false);
const generatorMode = ref<'username' | 'password'>('password');
const generatorTarget = ref<'standalone' | 'username' | 'password'>('standalone');
const passwordGeneratorType = ref<'password' | 'passphrase'>('password');
const generatedValue = ref('');
const generatorError = ref('');
const autofillStatus = ref<'unsupported' | 'available' | 'enabled'>('available');
const pendingAutofill = ref<PendingAutofillRequest>();
const pendingAutofillAccount = ref<VaultAccount>();
let timer: ReturnType<typeof setInterval> | undefined;
let autofillPollTimer: ReturnType<typeof setInterval> | undefined;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let autoBackupTimer: ReturnType<typeof setTimeout> | undefined;
let autoBackupRunning = false;
let autoBackupQueued = false;
let navigationReady = false;
let applyingHistory = false;
let unlistenCloseRequested: (() => void) | undefined;
let unlistenFocusChanged: (() => void) | undefined;
const hotpInFlight = new Set<string>();

const form = reactive({
  type: 'login' as AccountType,
  issuer: '', account: '', secret: '', algorithm: 'SHA1' as OtpAccount['algorithm'],
  digits: 6 as OtpAccount['digits'], period: 30, counter: 0, notes: '',
  keywords: '', password: '', customFields: [] as AccountCustomField[],
});
const passwordOptions = reactive({ ...DEFAULT_PASSWORD_OPTIONS, length: 12 });
const passphraseOptions = reactive({ ...DEFAULT_PASSPHRASE_OPTIONS });
const usernameOptions = reactive({ ...DEFAULT_USERNAME_OPTIONS });

const locale = computed(() => resolveLocale(settings.value.language));
const tr = (key: MessageKey, params?: Record<string, string | number>) => translate(locale.value, key, params);
const activeAccounts = computed(() => accounts.value.filter((account) => !account.deletedAt));
const otpAccounts = computed(() => activeAccounts.value.filter(isOtpAccount));
const trashedAccounts = computed(() => accounts.value.filter((account) => account.deletedAt));
const webdavConfig = computed<WebDavBackupConfig>(() => ({
  provider: 'webdav',
  url: settings.value.webdavUrl.trim().replace(/\/$/, ''),
  folder: settings.value.webdavFolder.trim().replace(/^\/+|\/+$/g, ''),
  username: settings.value.webdavUsername.trim(),
  password: settings.value.webdavPassword,
  fileName: '',
  autoBackup: settings.value.webdavAutoBackup,
}));
const filteredAccounts = computed(() => {
  const query = search.value.trim().toLowerCase();
  if (!query) return activeAccounts.value;
  return activeAccounts.value.filter((item) => [
    item.issuer, item.account, item.notes, ...(item.customFields ?? []).flatMap((field) => [field.name, field.value]),
  ].join(' ').toLowerCase().includes(query));
});
const passwordCharacterTypesSelected = computed(() => (
  passwordGeneratorType.value === 'passphrase'
  || passwordOptions.uppercase || passwordOptions.lowercase || passwordOptions.numbers || passwordOptions.special
));

function notify(message: string, error = false) {
  toast.value = message;
  toastError.value = error;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = ''), 2600);
}

async function openGitHub() {
  await invoke('plugin:opener|open_url', { url: 'https://github.com/jockiller/O2FA' });
  showAbout.value = false;
}

async function openLatestRelease() {
  await invoke('plugin:opener|open_url', { url: GITHUB_LATEST_RELEASE_URL });
  availableUpdate.value = undefined;
}

async function refreshCodes() {
  const now = Date.now();
  tick.value = now;
  const values = await Promise.all(otpAccounts.value.map(async (account) => [account.id, await generateOtp(account, now)] as const));
  codes.value = Object.fromEntries(values);
}

async function setLoadedAccounts(value: VaultAccount[]) {
  const retained = withoutExpiredTrash(value);
  accounts.value = retained;
  if (retained.length !== value.length) {
    await saveAccounts(retained);
    scheduleAutoBackup();
  }
  await refreshCodes();
}

async function syncAutofill(masterPassword?: string) {
  const fillable = accounts.value
    .filter((account) => !account.deletedAt && Boolean(account.account || account.password))
    .map((account) => ({
      id: account.id,
      issuer: account.issuer,
      account: account.account,
      password: account.password ?? '',
      keywords: account.keywords,
      notes: account.notes,
    }));
  try {
    await invoke('autofill_sync', {
      accountsJson: JSON.stringify(fillable),
      masterPassword,
      lockMode: settings.value.lockMode,
      biometricEnabled: settings.value.biometricEnabled,
      language: settings.value.language,
    });
  } catch (error) {
    console.error(APP_LOG_PREFIX, 'Autofill credential synchronization failed', logError(error));
  }
}

async function refreshAutofillStatus() {
  try {
    autofillStatus.value = await invoke<typeof autofillStatus.value>('autofill_status');
  } catch {
    autofillStatus.value = 'unsupported';
  }
}

async function refreshPendingAutofill() {
  if (phase.value !== 'ready') return;
  try {
    const raw = await invoke<string | null>('autofill_pending');
    if (!raw) {
      pendingAutofill.value = undefined;
      pendingAutofillAccount.value = undefined;
      return;
    }
    const next = JSON.parse(raw) as PendingAutofillRequest;
    if (!next.requestId || Date.now() - next.createdAt > 5 * 60 * 1000) return;
    if (pendingAutofill.value?.requestId !== next.requestId) {
      pendingAutofillAccount.value = undefined;
      primaryTab.value = 'vault';
      view.value = 'list';
    }
    pendingAutofill.value = next;
  } catch (error) {
    console.error(APP_LOG_PREFIX, 'Unable to read pending Autofill request', logError(error));
  }
}

function autofillTarget(request: PendingAutofillRequest): string {
  return `${request.webDomain || ''} ${request.packageName || ''}`.toLowerCase();
}

const pendingAutofillAccounts = computed(() => {
  if (!pendingAutofill.value) return [];
  const target = autofillTarget(pendingAutofill.value);
  const score = (account: VaultAccount) => account.keywords.some((keyword) => {
    const terms = keyword.toLowerCase().split(/\s+/).filter((term) => term.length >= 2);
    return terms.length > 0 && terms.every((term) => target.includes(term));
  }) ? 1 : 0;
  return [...activeAccounts.value].filter((account) => account.account || account.password)
    .sort((left, right) => score(right) - score(left));
});

const listAccounts = computed(() => pendingAutofill.value ? pendingAutofillAccounts.value : filteredAccounts.value);

async function completePendingAutofill(associate: boolean) {
  const request = pendingAutofill.value;
  const account = pendingAutofillAccount.value;
  if (!request || !account) return notify(tr('autofillNoAccount'), true);
  if (associate) {
    const target = (request.webDomain || request.packageName).trim().toLowerCase();
    if (target && !account.keywords.some((keyword) => keyword.toLowerCase() === target)) {
      accounts.value = accounts.value.map((item) => item.id === account.id
        ? { ...item, keywords: [...item.keywords, target] }
        : item);
      await persistAccounts('accountSaved');
    }
  }
  try {
    await invoke('autofill_complete', { requestId: request.requestId, accountId: account.id, associate });
    pendingAutofill.value = undefined;
    pendingAutofillAccount.value = undefined;
    notify(tr('fillOnly'));
  } catch (error) {
    console.error(APP_LOG_PREFIX, 'Unable to complete Autofill request', logError(error));
    notify(tr('autofillNoAccount'), true);
  }
}

async function fillPendingAccount(account: VaultAccount, associate: boolean) {
  pendingAutofillAccount.value = account;
  await completePendingAutofill(associate);
}

async function openAutofillSettings() {
  try {
    await invoke('open_autofill_settings');
  } catch (error) {
    console.error(APP_LOG_PREFIX, 'Unable to open Android Autofill settings', logError(error));
    notify(tr('autofillOpenFailed'), true);
  }
}

async function initialize() {
  appVersion.value = await getVersion();
  settings.value = await loadSettings();
  document.documentElement.lang = locale.value;
  biometricReady.value = await biometricAvailable();
  if (settings.value.biometricEnabled && settings.value.biometricBackend !== 'android-keystore-v1') {
    settings.value = { ...settings.value, biometricEnabled: false, biometricBackend: '' };
    await saveSettings(settings.value);
  }
  const configured = await isConfigured();
  if (configured && settings.value.lockMode === 'never') {
    const rememberedAccounts = await restoreRememberedVault();
    if (rememberedAccounts) {
      await setLoadedAccounts(rememberedAccounts);
      await syncAutofill();
      phase.value = 'ready';
      view.value = 'list';
      resetNavigation();
      void checkRemoteBackupUpdate();
      return;
    }
  }
  phase.value = configured ? 'locked' : 'setup';
  if (phase.value === 'locked' && settings.value.biometricEnabled && biometricReady.value) await unlockWithBiometrics();
}

function resetNavigation() {
  history.replaceState({ o2fa: true, view: view.value }, '');
  navigationReady = true;
}

async function closeOverlays() {
  deleting.value = undefined;
  pendingImport.value = [];
  if (!backupBusy.value) {
    await dismissAutomaticBackupPrompt();
    restoreBackup.value = undefined;
    deleteBackup.value = undefined;
    restorePassword.value = '';
  }
  showPlaintextWarning.value = false;
  showBiometricPassword.value = false;
  showAbout.value = false;
  availableUpdate.value = undefined;
  exportQr.value = '';
}

async function closeRestoreBackup() {
  if (backupBusy.value) return;
  await dismissAutomaticBackupPrompt();
  restoreBackup.value = undefined;
  restorePassword.value = '';
}

function closeDeleteBackup() {
  if (!backupBusy.value) deleteBackup.value = undefined;
}

function hasOverlay(): boolean {
  return Boolean(
    deleting.value || pendingImport.value.length || restoreBackup.value || deleteBackup.value
    || showPlaintextWarning.value || showBiometricPassword.value || showAbout.value || availableUpdate.value || exportQr.value,
  );
}

function handlePopState(event: PopStateEvent) {
  if (phase.value !== 'ready') return;
  const state = event.state as { o2fa?: boolean; view?: View } | null;
  closeOverlays();
  applyingHistory = true;
  view.value = state?.o2fa && state.view ? state.view : 'list';
  if (view.value === 'list') primaryTab.value = 'vault';
  queueMicrotask(() => { applyingHistory = false; });
}

function goBack() {
  if (navigationReady && view.value !== 'list') history.back();
  else if (primaryTab.value !== 'vault') openVaultTab();
  else view.value = 'list';
}

watch(view, (next, previous) => {
  if (!navigationReady || applyingHistory || phase.value !== 'ready' || next === previous) return;
  history.pushState({ o2fa: true, view: next }, '');
});

function importedAccount(value: ParsedOtpAccount): OtpAccount {
  return {
    ...value,
    id: crypto.randomUUID(),
    notes: '',
    keywords: [],
    password: '',
    customFields: [],
    createdAt: Date.now(),
  };
}

async function handleImportedValue(raw: string) {
  const parsed = await parseOtpImport(raw);
  if (parsed.accounts.length === 1) {
    const [account] = parsed.accounts;
    Object.assign(form, account);
    importWarnings.value = parsed.warnings;
    notify(parsed.warnings[0] ?? tr('qrLoaded'));
    return;
  }
  pendingImport.value = parsed.accounts;
  importWarnings.value = parsed.warnings;
}

async function scanQr() {
  if (importBusy.value) return;
  importBusy.value = true;
  let scanBackListener: Awaited<ReturnType<typeof onBackButtonPress>> | undefined;
  try {
    const { Format, cancel, checkPermissions, requestPermissions, scan } = await import('@tauri-apps/plugin-barcode-scanner');
    let permission = await checkPermissions();
    if (permission !== 'granted' && permission !== 'denied') permission = await requestPermissions();
    if (permission !== 'granted') throw new Error('camera-permission-denied');
    let finishCancellation: (() => void) | undefined;
    const cancelled = new Promise<undefined>((resolve) => { finishCancellation = () => resolve(undefined); });
    scanBackListener = await onBackButtonPress(() => {
      finishCancellation?.();
      void cancel().catch(() => undefined);
    });
    const result = await Promise.race([
      scan({ cameraDirection: 'back', windowed: false, formats: [Format.QRCode] }),
      cancelled,
    ]);
    if (!result) return;
    await handleImportedValue(result.content);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error ?? '');
    if (message === 'camera-permission-denied') notify(tr('cameraPermissionDenied'), true);
    else if (!/cancel/i.test(message)) notify(tr('qrScanFailed'), true);
  } finally {
    await scanBackListener?.unregister();
    importBusy.value = false;
  }
}

async function selectQrImage(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file || importBusy.value) return;
  importBusy.value = true;
  try {
    await handleImportedValue(await decodeQrImage(file));
  } catch {
    notify(tr('qrImageFailed'), true);
  } finally {
    importBusy.value = false;
  }
}

async function confirmImportedAccounts() {
  const imported = pendingImport.value.map(importedAccount);
  accounts.value = [...accounts.value, ...imported];
  pendingImport.value = [];
  await persistAccounts('accountsImported');
  view.value = 'list';
}

async function submitAuth() {
  if (authBusy.value) return;
  if (phase.value === 'setup' && password.value !== passwordConfirm.value) return notify(tr('passwordMismatch'), true);
  authBusy.value = true;
  try {
    if (phase.value === 'setup') {
      await createVault(password.value);
      accounts.value = [];
    } else {
      await setLoadedAccounts(await unlockVault(password.value));
    }
    await setRememberedUnlock(settings.value.lockMode === 'never');
    await syncAutofill(password.value);
    password.value = '';
    passwordConfirm.value = '';
    phase.value = 'ready';
    view.value = 'list';
    primaryTab.value = 'vault';
    resetNavigation();
    void checkRemoteBackupUpdate();
  } catch (error) {
    notify(error instanceof Error && error.message === 'password-too-short' ? tr('passwordShort') : tr('invalidPassword'), true);
  } finally {
    authBusy.value = false;
  }
}

async function unlockWithBiometrics() {
  if (authBusy.value) return;
  authBusy.value = true;
  try {
    const savedPassword = await biometricPassword();
    await setLoadedAccounts(await unlockVault(savedPassword));
    await setRememberedUnlock(settings.value.lockMode === 'never');
    await syncAutofill(savedPassword);
    phase.value = 'ready';
    view.value = 'list';
    primaryTab.value = 'vault';
    resetNavigation();
    void checkRemoteBackupUpdate();
  } catch {
    notify(tr('bioFailed'), true);
  } finally {
    authBusy.value = false;
  }
}

async function lock() {
  clearTimeout(autoBackupTimer);
  autoBackupTimer = undefined;
  autoBackupQueued = false;
  await setRememberedUnlock(false);
  lockVault();
  await invoke('autofill_lock').catch((error) => {
    console.error(APP_LOG_PREFIX, 'Unable to lock Autofill session', logError(error));
  });
  accounts.value = [];
  codes.value = {};
  view.value = 'list';
  primaryTab.value = 'vault';
  phase.value = 'locked';
  navigationReady = false;
  history.replaceState(null, '');
}

function resetForm(account?: VaultAccount) {
  editingId.value = account?.id;
  importWarnings.value = [];
  Object.assign(form, account ? {
    issuer: account.issuer, account: account.account, secret: isOtpAccount(account) ? account.secret : '',
    type: account.type, algorithm: isOtpAccount(account) ? account.algorithm : 'SHA1', digits: isOtpAccount(account) ? account.digits : 6,
    period: account.type === 'totp' ? account.period : 30, counter: isHotp(account) ? account.counter : 0, notes: account.notes,
    keywords: account.keywords.join(', '), password: account.password ?? '', customFields: (account.customFields ?? []).map((field) => ({ ...field })),
  } : { type: 'login', issuer: '', account: '', secret: '', algorithm: 'SHA1', digits: 6, period: 30, counter: 0, notes: '', keywords: '', password: '', customFields: [] });
  passwordVisible.value = false;
  generatorTarget.value = 'standalone';
  primaryTab.value = 'vault';
  view.value = 'account';
}

function addCustomField() {
  form.customFields.push({ name: '', value: '' });
}

function removeCustomField(index: number) {
  form.customFields.splice(index, 1);
}

function regenerateCredential() {
  generatorError.value = '';
  try {
    generatedValue.value = generatorMode.value === 'username'
      ? generateUsername(usernameOptions)
      : passwordGeneratorType.value === 'passphrase'
        ? generatePassphrase(passphraseOptions)
        : generatePassword(passwordOptions);
  } catch {
    generatedValue.value = '';
    generatorError.value = tr('generatorInvalid');
  }
}

function selectGeneratorMode(mode: 'username' | 'password') {
  generatorMode.value = mode;
  if (generatorTarget.value !== 'standalone') generatorTarget.value = mode;
  regenerateCredential();
}

function openGeneratorTab(target: 'standalone' | 'username' | 'password' = 'standalone') {
  generatorTarget.value = target;
  if (target !== 'standalone') generatorMode.value = target;
  primaryTab.value = 'generator';
  view.value = 'list';
  regenerateCredential();
}

function openVaultTab() {
  primaryTab.value = 'vault';
  view.value = generatorTarget.value === 'standalone' ? 'list' : 'account';
  generatorTarget.value = 'standalone';
}

function openSettingsTab() {
  generatorTarget.value = 'standalone';
  primaryTab.value = 'settings';
  view.value = 'list';
}

async function useGeneratedCredential() {
  if (!generatedValue.value) return;
  if (generatorTarget.value === 'username') form.account = generatedValue.value;
  else if (generatorTarget.value === 'password') {
    form.password = generatedValue.value;
    passwordVisible.value = true;
  } else {
    await copyGeneratedCredential();
    return;
  }
  openVaultTab();
}

async function copyGeneratedCredential() {
  if (!generatedValue.value) return;
  await writeText(generatedValue.value);
  notify(tr(generatorMode.value === 'username' ? 'usernameCopied' : 'passwordCopied'));
}

async function copyAccountPassword() {
  if (!form.password) return;
  await writeText(form.password);
  notify(tr('passwordCopied'));
}

async function copyUsername(account: VaultAccount) {
  if (!account.account) return;
  await writeText(account.account);
  notify(tr('usernameCopied'));
}

async function copyAccountPasswordFromList(account: VaultAccount) {
  if (!account.password) return;
  await writeText(account.password);
  notify(tr('passwordCopied'));
}

async function persistAccounts(message: MessageKey) {
  await saveAccounts(accounts.value);
  await syncAutofill();
  await refreshCodes();
  notify(tr(message));
  scheduleAutoBackup();
}

async function saveAccount() {
  const secret = form.type === 'login' ? '' : normalizeBase32(form.secret);
  if (!form.issuer.trim() || !form.account.trim() || (form.type !== 'login' && !secret)) return notify(tr('required'), true);
  const counter = Number(form.counter);
  if (form.type === 'hotp' && (!Number.isSafeInteger(counter) || counter < 0)) return notify(tr('invalidCounter'), true);
  const existing = editingId.value ? accounts.value.find((item) => item.id === editingId.value) : undefined;
  const common = {
    id: existing?.id ?? crypto.randomUUID(), issuer: form.issuer.trim(), account: form.account.trim(),
    notes: form.notes.trim(),
    keywords: form.keywords.split(',').map((value) => value.trim().toLowerCase()).filter(Boolean),
    createdAt: existing?.createdAt ?? Date.now(),
    password: form.password,
    customFields: form.customFields
      .map((field) => ({
        name: field.name.trim(),
        value: field.value,
        ...(Number.isInteger(field.type) ? { type: field.type } : {}),
      }))
      .filter((field) => field.name || field.value),
    passkeys: existing?.passkeys ?? [],
    ...(existing?.importMetadata ? { importMetadata: existing.importMetadata } : {}),
    ...(existing?.deletedAt ? { deletedAt: existing.deletedAt } : {}),
  };
  const next: VaultAccount = form.type === 'login'
    ? { ...common, type: 'login', password: form.password }
    : form.type === 'hotp'
      ? { ...common, secret, algorithm: form.algorithm, digits: form.digits, type: 'hotp', counter }
      : { ...common, secret, algorithm: form.algorithm, digits: form.digits, type: 'totp', period: Math.max(5, Math.min(300, Number(form.period) || 30)) };
  accounts.value = existing ? accounts.value.map((item) => item.id === existing.id ? next : item) : [...accounts.value, next];
  await persistAccounts('accountSaved');
  view.value = 'list';
}

async function copyCode(account: VaultAccount) {
  if (!isOtpAccount(account)) {
    await writeText(account.password);
    notify(tr('passwordCopied'));
    return;
  }
  if (isHotp(account) && hotpInFlight.has(account.id)) return;
  const code = codes.value[account.id];
  if (!code) return;
  if (isHotp(account)) hotpInFlight.add(account.id);
  try {
    await writeText(code);
    if (isHotp(account)) {
      accounts.value = accounts.value.map((item) => item.id === account.id ? advanceHotp(account) : item);
      await saveAccounts(accounts.value);
      await refreshCodes();
      scheduleAutoBackup();
    }
    notify(tr('copied'));
  } finally {
    hotpInFlight.delete(account.id);
  }
}

async function moveToTrash() {
  if (!deleting.value) return;
  const id = deleting.value.id;
  accounts.value = accounts.value.map((item) => item.id === id ? { ...item, deletedAt: Date.now() } : item);
  deleting.value = undefined;
  await persistAccounts('moved');
  view.value = 'list';
}

async function restoreAccount(account: VaultAccount) {
  accounts.value = accounts.value.map((item) => item.id === account.id ? { ...item, deletedAt: undefined } : item);
  await persistAccounts('restored');
}

async function permanentlyDelete(account: VaultAccount) {
  accounts.value = accounts.value.filter((item) => item.id !== account.id);
  await persistAccounts('deleted');
}

async function updateLanguage(language: MobileSettings['language']) {
  settings.value = { ...settings.value, language };
  await saveSettings(settings.value);
  document.documentElement.lang = locale.value;
  notify(tr('saved'));
}

async function updateLockMode(lockMode: LockMode) {
  try {
    await setRememberedUnlock(lockMode === 'never');
    settings.value = { ...settings.value, lockMode };
    await saveSettings(settings.value);
    await syncAutofill();
    notify(tr('saved'));
  } catch {
    notify(tr('lockPolicyFailed'), true);
  }
}

async function setBiometric(enabled: boolean) {
  if (enabled) {
    if (!biometricReady.value) return notify(tr('biometricUnavailable'), true);
    showBiometricPassword.value = true;
    return;
  }
  try { await disableBiometric(); } catch { /* Already absent is equivalent to disabled. */ }
  settings.value = { ...settings.value, biometricEnabled: false, biometricBackend: '' };
  await saveSettings(settings.value);
  await syncAutofill();
  notify(tr('saved'));
}

async function confirmBiometric() {
  if (!biometricPasswordInput.value || biometricBusy.value) return;
  biometricBusy.value = true;
  console.info(APP_LOG_PREFIX, 'Biometric enable confirmation started');
  try {
    await unlockVault(biometricPasswordInput.value);
    console.info(APP_LOG_PREFIX, 'Master password verified for biometric enable');
    await enableBiometric(biometricPasswordInput.value);
    console.info(APP_LOG_PREFIX, 'Biometric helper completed');
    settings.value = { ...settings.value, biometricEnabled: true, biometricBackend: 'android-keystore-v1' };
    await saveSettings(settings.value);
    await syncAutofill(biometricPasswordInput.value);
    console.info(APP_LOG_PREFIX, 'Biometric enabled state persisted');
    biometricPasswordInput.value = '';
    showBiometricPassword.value = false;
    notify(tr('saved'));
  } catch (error) {
    console.error(APP_LOG_PREFIX, 'Biometric enable confirmation failed', logError(error));
    const message = error instanceof Error ? error.message : '';
    notify(message === 'invalid-password' ? tr('invalidPassword') : message === 'biometric-secret-not-saved' ? tr('bioSaveFailed') : tr('bioFailed'), true);
  } finally {
    biometricBusy.value = false;
  }
}

async function saveCloudSettings() {
  settings.value = { ...settings.value };
  await saveSettings(settings.value);
  notify(tr('saved'));
}

async function rememberRemoteBackup(name: string, createdAt: number) {
  if (settings.value.webdavLastKnownBackup === name && settings.value.webdavLastKnownBackupAt >= createdAt) return;
  settings.value = {
    ...settings.value,
    webdavLastKnownBackup: name,
    webdavLastKnownBackupAt: Math.max(settings.value.webdavLastKnownBackupAt, createdAt),
  };
  await saveSettings(settings.value);
}

async function dismissAutomaticBackupPrompt() {
  if (!automaticBackupPrompt.value || !restoreBackup.value) return;
  const backup = restoreBackup.value;
  automaticBackupPrompt.value = false;
  await rememberRemoteBackup(backup.name, backup.createdAt);
}

function openRestoreBackup(backup: RemoteBackupFile) {
  automaticBackupPrompt.value = false;
  restoreBackup.value = backup;
  restorePassword.value = '';
}

async function checkRemoteBackupUpdate() {
  if (!webdavConfig.value.url || !/^https?:\/\//i.test(webdavConfig.value.url) || backupBusy.value) return;
  try {
    const backups = await listWebDavBackupFiles(webdavConfig.value);
    const latest = backups[0];
    if (!latest
      || latest.name === settings.value.webdavLastKnownBackup
      || latest.createdAt <= settings.value.webdavLastKnownBackupAt) return;
    remoteBackups.value = backups;
    restoreBackup.value = latest;
    restorePassword.value = '';
    automaticBackupPrompt.value = true;
  } catch (error) {
    console.info(APP_LOG_PREFIX, 'Startup WebDAV synchronization check skipped', logError(error));
  }
}

async function saveAutoBackupSetting() {
  settings.value = { ...settings.value };
  await saveSettings(settings.value);
  if (!settings.value.webdavAutoBackup) {
    clearTimeout(autoBackupTimer);
    autoBackupTimer = undefined;
    autoBackupQueued = false;
  }
  notify(tr(settings.value.webdavAutoBackup ? 'autoBackupEnabled' : 'autoBackupDisabled'));
}

function validateWebDav(): boolean {
  if (!webdavConfig.value.url || !/^https?:\/\//i.test(webdavConfig.value.url)) {
    notify(tr('webdavRequired'), true);
    return false;
  }
  return true;
}

function scheduleAutoBackup() {
  clearTimeout(autoBackupTimer);
  if (!settings.value.webdavAutoBackup) return;
  autoBackupTimer = setTimeout(() => { void runAutoBackup(); }, 800);
}

async function runAutoBackup() {
  if (!settings.value.webdavAutoBackup) return;
  autoBackupTimer = undefined;
  if (autoBackupRunning || backupBusy.value) {
    autoBackupQueued = true;
    if (!autoBackupRunning) scheduleAutoBackup();
    return;
  }
  const config = webdavConfig.value;
  if (!config.url || !/^https?:\/\//i.test(config.url)) {
    console.error(APP_LOG_PREFIX, 'Automatic WebDAV backup skipped: invalid endpoint');
    notify(tr('autoBackupFailed'), true);
    return;
  }
  autoBackupQueued = false;
  autoBackupRunning = true;
  try {
    const createdAt = Date.now();
    const uploaded = await uploadWebDavBackupFile(config, backupVersionFileName(createdAt), await exportEncryptedVault(createdAt));
    await rememberRemoteBackup(uploaded.name, uploaded.createdAt);
    console.info(APP_LOG_PREFIX, 'Automatic WebDAV backup completed', {
      target: logUrl(config.url),
      folder: config.folder,
      createdAt,
    });
    notify(tr('autoBackupComplete'));
  } catch (error) {
    console.error(APP_LOG_PREFIX, 'Automatic WebDAV backup failed', logError(error));
    notify(tr('autoBackupFailed'), true);
  } finally {
    autoBackupRunning = false;
    if (autoBackupQueued) {
      autoBackupQueued = false;
      scheduleAutoBackup();
    }
  }
}

function versionParts(value: string): number[] | undefined {
  const match = value.trim().replace(/^v/i, '').match(/^(\d+)\.(\d+)\.(\d+)/);
  return match ? match.slice(1).map(Number) : undefined;
}

function isNewerVersion(candidate: string, current: string): boolean {
  const next = versionParts(candidate);
  const installed = versionParts(current);
  if (!next || !installed) throw new Error('invalid-release-version');
  for (let index = 0; index < next.length; index += 1) {
    if (next[index] !== installed[index]) return next[index]! > installed[index]!;
  }
  return false;
}

async function checkForUpdates() {
  if (updateBusy.value) return;
  updateBusy.value = true;
  try {
    const response = await nativeWebDavFetch(GITHUB_LATEST_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'O2FA-Mobile' },
    });
    if (!response.ok) throw new Error(`GitHub release request failed (${response.status})`);
    const release = JSON.parse(await response.text()) as { tag_name?: unknown; name?: unknown };
    if (typeof release.tag_name !== 'string') throw new Error('invalid-release');
    const version = release.tag_name.replace(/^v/i, '');
    if (isNewerVersion(version, appVersion.value)) {
      availableUpdate.value = {
        version,
        name: typeof release.name === 'string' && release.name.trim() ? release.name : `O2FA ${version}`,
      };
    } else {
      notify(tr('alreadyLatest', { version: appVersion.value }));
    }
  } catch (error) {
    console.error(APP_LOG_PREFIX, 'Update check failed', logError(error));
    notify(tr('updateCheckFailed'), true);
  } finally {
    updateBusy.value = false;
  }
}

async function loadRemoteBackups() {
  if (!validateWebDav() || backupBusy.value) return;
  backupBusy.value = true;
  console.info(APP_LOG_PREFIX, 'WebDAV version list requested', {
    target: logUrl(webdavConfig.value.url),
    folder: webdavConfig.value.folder,
    hasCredentials: Boolean(webdavConfig.value.username || webdavConfig.value.password),
  });
  try {
    await saveCloudSettings();
    remoteBackups.value = await listWebDavBackupFiles(webdavConfig.value);
    notify(tr('backupListLoaded'));
  } catch (error) {
    console.error(APP_LOG_PREFIX, 'WebDAV version list failed', logError(error));
    notify(tr('backupFailed'), true);
  } finally {
    backupBusy.value = false;
  }
}

async function backupNow() {
  if (!validateWebDav() || backupBusy.value) return;
  backupBusy.value = true;
  console.info(APP_LOG_PREFIX, 'WebDAV backup requested', {
    target: logUrl(webdavConfig.value.url),
    folder: webdavConfig.value.folder,
    hasCredentials: Boolean(webdavConfig.value.username || webdavConfig.value.password),
  });
  try {
    await saveCloudSettings();
    const createdAt = Date.now();
    const uploaded = await uploadWebDavBackupFile(webdavConfig.value, backupVersionFileName(createdAt), await exportEncryptedVault(createdAt));
    await rememberRemoteBackup(uploaded.name, uploaded.createdAt);
    remoteBackups.value = await listWebDavBackupFiles(webdavConfig.value);
    notify(tr('backupComplete'));
  } catch (error) {
    console.error(APP_LOG_PREFIX, 'WebDAV backup failed', logError(error));
    notify(tr('backupFailed'), true);
  } finally {
    backupBusy.value = false;
  }
}

async function confirmRestoreBackup() {
  if (!restoreBackup.value || !restorePassword.value || backupBusy.value) return;
  backupBusy.value = true;
  try {
    const contents = await downloadWebDavBackupFile(webdavConfig.value, restoreBackup.value.name);
    const restoredWithPassword = restorePassword.value;
    await setLoadedAccounts(await importEncryptedVault(contents, restoredWithPassword));
    await rememberRemoteBackup(restoreBackup.value.name, restoreBackup.value.createdAt);
    automaticBackupPrompt.value = false;
    await setRememberedUnlock(settings.value.lockMode === 'never');
    await syncAutofill(restoredWithPassword);
    restoreBackup.value = undefined;
    restorePassword.value = '';
    notify(tr('backupRestored'));
  } catch (error) {
    console.error(APP_LOG_PREFIX, 'WebDAV restore failed', logError(error));
    notify(error instanceof Error && error.message === 'invalid-password' ? tr('invalidPassword') : tr('restoreFailed'), true);
  } finally {
    backupBusy.value = false;
  }
}

async function confirmDeleteBackup() {
  if (!deleteBackup.value || backupBusy.value) return;
  backupBusy.value = true;
  try {
    await deleteWebDavBackupFile(webdavConfig.value, deleteBackup.value.name);
    remoteBackups.value = remoteBackups.value.filter((item) => item.name !== deleteBackup.value?.name);
    if (remoteBackups.value[0]) await rememberRemoteBackup(remoteBackups.value[0].name, remoteBackups.value[0].createdAt);
    deleteBackup.value = undefined;
    notify(tr('backupDeleted'));
  } catch (error) {
    console.error(APP_LOG_PREFIX, 'WebDAV backup deletion failed', logError(error));
    notify(tr('backupFailed'), true);
  } finally {
    backupBusy.value = false;
  }
}

async function exportPlaintext() {
  const now = Date.now();
  const contents = JSON.stringify(buildPlaintextExport(activeAccounts.value, now), null, 2);
  const fileName = plaintextExportFilename(now);
  try {
    await invoke<string>('save_download', { fileName, contents });
    showPlaintextWarning.value = false;
    notify(tr('exportSaved', { file: fileName }));
  } catch (error) {
    console.error(APP_LOG_PREFIX, 'Plaintext export failed', logError(error));
    notify(tr('exportFailed'), true);
  }
}

async function showUniversalQr() {
  if (!otpAccounts.value.length) return notify(tr('nothingToExport'), true);
  try {
    exportQr.value = await createQrDataUrl(createGoogleMigrationUri(otpAccounts.value), 520);
  } catch {
    notify(tr('exportFailed'), true);
  }
}

function formatBackupDate(createdAt: number): string {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'medium' }).format(createdAt);
}

onMounted(async () => {
  window.addEventListener('popstate', handlePopState);
  unlistenCloseRequested = await getCurrentWindow().onCloseRequested((event) => {
    if (phase.value !== 'ready' || (view.value === 'list' && primaryTab.value === 'vault' && !hasOverlay())) return;
    event.preventDefault();
    if (hasOverlay()) closeOverlays();
    else goBack();
  });
  unlistenFocusChanged = await getCurrentWindow().onFocusChanged(({ payload: focused }) => {
    if (focused) void refreshAutofillStatus();
  });
  await initialize();
  await refreshAutofillStatus();
  await refreshPendingAutofill();
  timer = setInterval(() => { if (phase.value === 'ready') void refreshCodes(); }, 1000);
  autofillPollTimer = setInterval(() => { void refreshPendingAutofill(); }, 500);
});
onBeforeUnmount(() => {
  unlistenCloseRequested?.();
  unlistenFocusChanged?.();
  window.removeEventListener('popstate', handlePopState);
  clearInterval(timer);
  clearInterval(autofillPollTimer);
  clearTimeout(toastTimer);
  clearTimeout(autoBackupTimer);
  autoBackupQueued = false;
  lockVault();
  if (settings.value.lockMode !== 'never') void invoke('autofill_lock');
});
</script>

<template>
  <main class="app-shell">
    <section v-if="phase === 'boot'" class="center-state">
      <img src="/icons/icon-128.png" alt="O2FA" class="boot-logo" />
      <p>{{ tr('opening') }}</p>
    </section>

    <section v-else-if="phase === 'setup' || phase === 'locked'" class="auth-view">
      <header class="brand-lockup">
        <img src="/icons/icon-128.png" alt="O2FA" />
        <div><h1>O2FA</h1><p>{{ tr('slogan') }}</p></div>
      </header>
      <div class="auth-copy">
        <h2>{{ tr(phase === 'setup' ? 'createTitle' : 'unlockTitle') }}</h2>
        <p>{{ tr(phase === 'setup' ? 'createDesc' : 'unlockDesc') }}</p>
      </div>
      <form class="auth-form" @submit.prevent="submitAuth">
        <label>{{ tr('password') }}<input v-model="password" type="password" autocomplete="current-password" /></label>
        <label v-if="phase === 'setup'">{{ tr('confirm') }}<input v-model="passwordConfirm" type="password" autocomplete="new-password" /></label>
        <button class="primary wide" :disabled="authBusy"><Lock :size="17" />{{ tr(phase === 'setup' ? 'create' : 'unlock') }}</button>
        <button v-if="phase === 'locked' && settings.biometricEnabled && biometricReady" type="button" class="secondary wide biometric-auth" :disabled="authBusy" @click="unlockWithBiometrics">
          <Fingerprint :size="19" />{{ tr('biometricUnlock') }}
        </button>
      </form>
      <p class="local-note"><ShieldCheck :size="14" />{{ tr('encrypted') }}</p>
    </section>

    <template v-else>
      <section v-if="pendingAutofill" class="autofill-request-banner">
        <div class="autofill-request-copy">
          <strong>{{ tr('autofillRequest') }}</strong>
          <small>{{ tr('autofillSource', { source: pendingAutofill.webDomain || pendingAutofill.packageName }) }}</small>
        </div>
      </section>
      <section v-if="primaryTab === 'vault' && view === 'list'" key="list" class="main-view tab-view">
        <header class="topbar">
          <button class="brand-mini" type="button" :aria-label="tr('about')" @click="showAbout = true"><img src="/icons/icon-128.png" alt="" /><strong>O2FA</strong></button>
          <div class="top-actions">
            <button class="icon-button" :aria-label="tr('trash')" @click="view = 'trash'"><Trash2 :size="19" /></button>
            <button class="icon-button" :aria-label="tr('lock')" @click="lock"><Lock :size="18" /></button>
            <button class="icon-button dark" :aria-label="tr('add')" @click="resetForm()"><Plus :size="20" /></button>
          </div>
        </header>
        <div class="search-box"><Search :size="17" /><input v-model="search" :placeholder="tr('search')" /><button v-if="search" @click="search = ''"><X :size="15" /></button></div>
        <div v-if="listAccounts.length" class="account-list">
          <article v-for="account in listAccounts" :key="account.id" class="account-row">
            <div class="account-main">
              <button class="account-identity" type="button" :aria-label="tr(pendingAutofill ? 'autofillRequest' : 'edit')" @click="pendingAutofill ? pendingAutofillAccount = account : resetForm(account)">
                <span class="service-avatar">{{ account.issuer.slice(0, 1).toUpperCase() }}</span>
                <span class="account-copy"><strong>{{ account.issuer }}</strong><small>{{ account.account }}</small></span>
              </button>
              <div v-if="isOtpAccount(account) && account.password" class="combined-copy-block">
                <button class="combined-code" type="button" :aria-label="tr('copy')" @click="copyCode(account)"><b>{{ codes[account.id] ?? '------' }}</b><i v-if="account.type === 'totp'" :style="{ '--progress': `${secondsRemaining(account.period, tick) / account.period * 100}%` }" /><small v-else>#{{ account.counter }}</small></button>
                <span class="credential-copy-row"><button type="button" @click="copyUsername(account)"><Clipboard :size="11" />{{ tr('copyUsernameShort') }}</button><button type="button" @click="copyAccountPasswordFromList(account)"><Clipboard :size="11" />{{ tr('copyPasswordShort') }}</button></span>
              </div>
              <button v-else-if="isOtpAccount(account)" class="code-block" type="button" :aria-label="tr('copy')" @click="copyCode(account)"><b>{{ codes[account.id] ?? '------' }}</b><i v-if="account.type === 'totp'" :style="{ '--progress': `${secondsRemaining(account.period, tick) / account.period * 100}%` }" /><small v-else class="hotp-counter">#{{ account.counter }}</small></button>
              <div v-else class="credential-copy-block"><button type="button" @click="copyUsername(account)"><Clipboard :size="13" />{{ tr('copyUsernameShort') }}</button><button type="button" :disabled="!account.password" @click="copyCode(account)"><Clipboard :size="13" />{{ tr('copyPasswordShort') }}</button></div>
            </div>
            <div v-if="pendingAutofill" class="account-actions autofill-account-actions">
              <button type="button" @click="fillPendingAccount(account, false)">{{ tr('fillOnly') }}</button>
              <button type="button" class="primary" @click="fillPendingAccount(account, true)">{{ tr('associateFill') }}</button>
            </div>
            <div v-else class="account-actions" :class="{ 'login-actions': !isOtpAccount(account) }">
              <button v-if="isOtpAccount(account)" @click="copyCode(account)"><Clipboard :size="15" />{{ tr('copy') }}</button>
              <button @click="resetForm(account)"><Pencil :size="15" />{{ tr('edit') }}</button>
            </div>
          </article>
        </div>
        <div v-else class="empty-state">
          <div class="empty-visual"><ShieldCheck :size="31" /></div>
          <h2>{{ tr(search ? 'noMatch' : 'empty') }}</h2>
          <p v-if="!search">{{ tr('emptyDesc') }}</p>
          <button v-if="!search" class="primary" @click="resetForm()"><Plus :size="17" />{{ tr('add') }}</button>
        </div>
      </section>

      <section v-else-if="view === 'account'" key="account" class="page-view">
        <header class="page-header"><button class="icon-button" @click="goBack"><ArrowLeft :size="21" /></button><h2>{{ tr(editingId ? 'edit' : 'add') }}</h2></header>
        <form class="page-content form-grid" @submit.prevent="saveAccount">
          <div v-if="!editingId" class="import-actions full">
            <button type="button" class="secondary" :disabled="importBusy" @click="scanQr"><Camera :size="18" />{{ tr('scanQr') }}</button>
            <button type="button" class="secondary" :disabled="importBusy" @click="imageInput?.click()"><FileImage :size="18" />{{ tr('selectImage') }}</button>
            <input ref="imageInput" class="visually-hidden" type="file" accept="image/*" @change="selectQrImage" />
          </div>
          <p v-if="importWarnings.length" class="import-warning full">{{ importWarnings.join(' · ') }}</p>
          <label class="full">{{ tr('service') }}<input v-model="form.issuer" /></label>
          <label class="full">{{ tr('account') }}<span class="input-with-actions account-input-actions"><input v-model="form.account" /><button type="button" class="inline-icon-button" :aria-label="tr('generateUsername')" @click="openGeneratorTab('username')"><Dices :size="19" /></button></span></label>
          <label class="full">{{ tr('accountType') }}<select v-model="form.type"><option value="login">{{ tr('passwordOnly') }}</option><option value="totp">TOTP</option><option value="hotp">HOTP</option></select></label>
          <label v-if="form.type !== 'login'" class="full">{{ tr('secret') }}<input v-model="form.secret" spellcheck="false" autocapitalize="characters" /></label>
          <label v-if="form.type !== 'login'">{{ tr('algorithm') }}<select v-model="form.algorithm"><option>SHA1</option><option>SHA256</option><option>SHA512</option></select></label>
          <label v-if="form.type !== 'login'">{{ tr('digits') }}<select v-model.number="form.digits"><option :value="6">6</option><option :value="8">8</option></select></label>
          <label v-if="form.type === 'totp'">{{ tr('period') }}<input v-model.number="form.period" type="number" min="5" max="300" /></label>
          <label v-else-if="form.type === 'hotp'">{{ tr('counter') }}<input v-model.number="form.counter" type="number" min="0" max="9007199254740991" /></label>
          <div class="full account-password-section">
            <label>{{ tr('accountPassword') }}
              <span class="input-with-actions">
                <input v-model="form.password" :type="passwordVisible ? 'text' : 'password'" autocomplete="new-password" :placeholder="tr('optional')" />
                <button type="button" class="inline-icon-button" :aria-label="tr(passwordVisible ? 'hidePassword' : 'showPassword')" @click="passwordVisible = !passwordVisible"><EyeOff v-if="passwordVisible" :size="18" /><Eye v-else :size="18" /></button>
                <button type="button" class="inline-icon-button" :disabled="!form.password" :aria-label="tr('copyPassword')" @click="copyAccountPassword"><Clipboard :size="18" /></button>
                <button type="button" class="inline-icon-button" :aria-label="tr('generatePassword')" @click="openGeneratorTab('password')"><Dices :size="19" /></button>
              </span>
            </label>
          </div>
          <div class="full custom-fields-section">
            <div class="field-section-heading"><span><strong>{{ tr('customFields') }}</strong><small>{{ tr('customFieldsHelp') }}</small></span><button type="button" class="secondary compact-button" @click="addCustomField"><Plus :size="16" />{{ tr('addField') }}</button></div>
            <div v-for="(field, index) in form.customFields" :key="index" class="custom-field-row">
              <input v-model="field.name" :aria-label="tr('fieldName')" :placeholder="tr('fieldName')" />
              <input v-model="field.value" :aria-label="tr('fieldValue')" :placeholder="tr('fieldValue')" />
              <button type="button" class="icon-button danger-icon" :aria-label="tr('removeField')" @click="removeCustomField(index)"><Trash2 :size="17" /></button>
            </div>
          </div>
          <label class="full">{{ tr('matchRules') }}<input v-model="form.keywords" :placeholder="tr('matchRulesPlaceholder')" /><small>{{ tr('matchRulesHelp') }}</small></label>
          <label class="full">{{ tr('notes') }}<textarea v-model="form.notes" rows="3"></textarea></label>
          <div class="form-actions full">
            <button v-if="editingId" type="button" class="danger" @click="deleting = accounts.find(item => item.id === editingId)"><Trash2 :size="17" />{{ tr('delete') }}</button>
            <span />
            <button type="button" class="secondary" @click="goBack">{{ tr('cancel') }}</button>
            <button class="primary"><Check :size="17" />{{ tr('save') }}</button>
          </div>
        </form>
      </section>

      <section v-else-if="primaryTab === 'generator'" key="generator" class="main-view tab-view generator-view">
        <header class="page-header"><h2>{{ tr('generator') }}</h2></header>
        <div class="generator-content">
          <div class="generator-tabs" role="tablist"><button type="button" :class="{ active: generatorMode === 'username' }" @click="selectGeneratorMode('username')">{{ tr('generatorUsername') }}</button><button type="button" :class="{ active: generatorMode === 'password' }" @click="selectGeneratorMode('password')">{{ tr('generatorPassword') }}</button></div>
          <div class="generator-result"><code>{{ generatedValue || tr('generatorInvalid') }}</code><button class="icon-button" :disabled="!generatedValue" :aria-label="tr('regenerate')" @click="regenerateCredential"><RefreshCw :size="18" /></button><button class="icon-button" :disabled="!generatedValue" :aria-label="tr('copy')" @click="copyGeneratedCredential"><Clipboard :size="18" /></button></div>
          <p v-if="generatorError" class="generator-error">{{ generatorError }}</p>
          <div v-if="generatorMode === 'username'" class="generator-settings">
            <label class="check-setting"><input v-model="usernameOptions.capitalize" type="checkbox" @change="regenerateCredential" />{{ tr('capitalize') }}</label>
            <label class="check-setting"><input v-model="usernameOptions.includeNumber" type="checkbox" @change="regenerateCredential" />{{ tr('includeNumber') }}</label>
          </div>
          <div v-else class="generator-settings">
            <label class="full">{{ tr('passwordType') }}<select v-model="passwordGeneratorType" @change="regenerateCredential"><option value="password">{{ tr('randomPassword') }}</option><option value="passphrase">{{ tr('passphrase') }}</option></select></label>
            <template v-if="passwordGeneratorType === 'password'">
              <label>{{ tr('passwordLength') }}<input v-model.number="passwordOptions.length" type="number" min="8" max="128" @input="regenerateCredential" /></label>
              <label>{{ tr('minNumbers') }}<input v-model.number="passwordOptions.minNumbers" type="number" min="0" max="9" @input="regenerateCredential" /></label>
              <label>{{ tr('minSpecial') }}<input v-model.number="passwordOptions.minSpecial" type="number" min="0" max="9" @input="regenerateCredential" /></label>
              <label class="check-setting"><input v-model="passwordOptions.uppercase" type="checkbox" @change="regenerateCredential" />{{ tr('uppercase') }}</label>
              <label class="check-setting"><input v-model="passwordOptions.lowercase" type="checkbox" @change="regenerateCredential" />{{ tr('lowercase') }}</label>
              <label class="check-setting"><input v-model="passwordOptions.numbers" type="checkbox" @change="regenerateCredential" />{{ tr('numbers') }}</label>
              <label class="check-setting"><input v-model="passwordOptions.special" type="checkbox" @change="regenerateCredential" />{{ tr('special') }}</label>
              <label class="check-setting"><input v-model="passwordOptions.avoidAmbiguous" type="checkbox" @change="regenerateCredential" />{{ tr('avoidAmbiguous') }}</label>
            </template>
            <template v-else>
              <label>{{ tr('wordCount') }}<input v-model.number="passphraseOptions.words" type="number" min="3" max="20" @input="regenerateCredential" /></label>
              <label>{{ tr('separator') }}<input v-model="passphraseOptions.separator" maxlength="10" @input="regenerateCredential" /></label>
              <label class="check-setting"><input v-model="passphraseOptions.capitalize" type="checkbox" @change="regenerateCredential" />{{ tr('capitalize') }}</label>
              <label class="check-setting"><input v-model="passphraseOptions.includeNumber" type="checkbox" @change="regenerateCredential" />{{ tr('includeNumber') }}</label>
            </template>
          </div>
          <button class="primary wide generator-primary-action" :disabled="!generatedValue || (generatorMode === 'password' && !passwordCharacterTypesSelected)" @click="useGeneratedCredential"><Clipboard v-if="generatorTarget === 'standalone'" :size="17" /><Check v-else :size="17" />{{ tr(generatorTarget === 'standalone' ? 'copy' : 'useGenerated') }}</button>
        </div>
      </section>

      <section v-else-if="primaryTab === 'settings'" key="settings" class="main-view tab-view settings-view">
        <header class="page-header"><h2>{{ tr('settings') }}</h2></header>
        <div class="settings-content">
          <section class="settings-section">
            <div class="section-heading"><ShieldCheck :size="21" /><div><strong>{{ tr('lockPolicy') }}</strong><small>{{ tr('lockPolicyDesc') }}</small></div></div>
            <div class="segmented two">
              <button :class="{ active: settings.lockMode === 'app-restart' }" @click="updateLockMode('app-restart')"><Lock :size="14" />{{ tr('lockOnRestart') }}</button>
              <button :class="{ active: settings.lockMode === 'never' }" @click="updateLockMode('never')">{{ tr('neverExpire') }}</button>
            </div>
            <div v-if="settings.lockMode === 'never'" class="notice"><AlertTriangle :size="15" />{{ tr('neverExpireWarning') }}</div>
          </section>
          <section class="settings-section">
            <div class="section-heading"><Fingerprint :size="21" /><div><strong>{{ tr('biometric') }}</strong><small>{{ tr('biometricDesc') }}</small></div></div>
            <div v-if="!biometricReady" class="notice">{{ tr('biometricUnavailable') }}</div>
            <button v-else type="button" class="secondary settings-command" :disabled="biometricBusy" @click="setBiometric(!settings.biometricEnabled)">
              <Fingerprint :size="18" />{{ tr(settings.biometricEnabled ? 'disableBiometric' : 'enableBiometric') }}
            </button>
          </section>
          <section class="settings-section">
            <div class="section-heading"><KeyRound :size="21" /><div><strong>{{ tr('autofill') }}</strong><small>{{ tr('autofillDesc') }}</small></div></div>
            <div class="notice" :class="{ success: autofillStatus === 'enabled' }">{{ tr(autofillStatus === 'enabled' ? 'autofillEnabled' : autofillStatus === 'unsupported' ? 'autofillUnsupported' : 'autofillDisabled') }}</div>
            <button v-if="autofillStatus !== 'unsupported'" type="button" class="secondary settings-command" @click="openAutofillSettings">
              <ExternalLink :size="18" />{{ tr(autofillStatus === 'enabled' ? 'manageAutofill' : 'enableAutofill') }}
            </button>
          </section>
          <section class="settings-section">
            <div class="section-heading"><Cloud :size="21" /><div><strong>{{ tr('cloudBackup') }}</strong><small>{{ tr('cloudBackupDesc') }}</small></div></div>
            <div class="settings-form">
              <label>{{ tr('webdavUrl') }}<input v-model="settings.webdavUrl" inputmode="url" placeholder="https://dav.example.com" /></label>
              <label>{{ tr('backupFolder') }}<input v-model="settings.webdavFolder" placeholder="o2fa" /></label>
              <label>{{ tr('username') }}<input v-model="settings.webdavUsername" autocomplete="username" /></label>
              <label>{{ tr('webdavPassword') }}<input v-model="settings.webdavPassword" type="password" autocomplete="current-password" /></label>
              <label class="check-row"><input v-model="settings.webdavAutoBackup" type="checkbox" @change="saveAutoBackupSetting" /><span>{{ tr('autoBackup') }}</span></label>
            </div>
            <button type="button" class="secondary settings-command" @click="saveCloudSettings"><Check :size="17" />{{ tr('saveBackupSettings') }}</button>
            <div class="command-grid">
              <button type="button" class="primary" :disabled="backupBusy" @click="backupNow"><Upload :size="17" />{{ tr('backupNow') }}</button>
              <button type="button" class="secondary" :disabled="backupBusy" @click="loadRemoteBackups"><RefreshCw :size="17" />{{ tr('manageBackups') }}</button>
            </div>
            <div v-if="remoteBackups.length" class="backup-list">
              <article v-for="backup in remoteBackups" :key="backup.id" class="backup-row">
                <div><strong>{{ formatBackupDate(backup.createdAt) }}</strong><small v-if="backup.size">{{ Math.ceil(backup.size / 1024) }} KB</small></div>
                <button type="button" class="icon-button" :aria-label="tr('restoreBackup')" @click="openRestoreBackup(backup)"><Download :size="18" /></button>
                <button type="button" class="icon-button danger-icon" :aria-label="tr('deleteBackup')" @click="deleteBackup = backup"><Trash2 :size="18" /></button>
              </article>
            </div>
            <p v-else class="section-note">{{ tr('remoteBackupHint') }}</p>
          </section>
          <section class="settings-section">
            <div class="section-heading"><Download :size="21" /><div><strong>{{ tr('export') }}</strong><small>{{ tr('exportDesc') }}</small></div></div>
            <div class="command-grid">
              <button type="button" class="secondary" @click="showPlaintextWarning = true"><Download :size="17" />{{ tr('exportFile') }}</button>
              <button type="button" class="secondary" :disabled="!otpAccounts.length" @click="showUniversalQr"><QrCode :size="17" />{{ tr('universalQr') }}</button>
            </div>
          </section>
          <section class="settings-section">
            <div class="section-heading"><Languages :size="21" /><div><strong>{{ tr('language') }}</strong></div></div>
            <select v-model="settings.language" @change="updateLanguage(settings.language)"><option value="auto">{{ tr('followSystem') }}</option><option v-for="option in LANGUAGE_OPTIONS" :key="option.value" :value="option.value">{{ option.label }}</option></select>
          </section>
          <section class="settings-section">
            <div class="section-heading"><RefreshCw :size="21" /><div><strong>{{ tr('checkUpdates') }}</strong><small>{{ tr('currentVersion', { version: appVersion }) }}</small></div></div>
            <button type="button" class="secondary settings-command" :disabled="updateBusy" @click="checkForUpdates"><RefreshCw :size="17" :class="{ spinning: updateBusy }" />{{ tr(updateBusy ? 'checkingUpdates' : 'checkNow') }}</button>
          </section>
          <button class="about-entry" type="button" @click="showAbout = true"><Info :size="16" />{{ tr('aboutEntry', { version: appVersion }) }}</button>
        </div>
      </section>

      <section v-else key="trash" class="page-view">
        <header class="page-header"><button class="icon-button" @click="goBack"><ArrowLeft :size="21" /></button><h2>{{ tr('trash') }}</h2></header>
        <div v-if="trashedAccounts.length" class="trash-list">
          <article v-for="account in trashedAccounts" :key="account.id" class="trash-row">
            <span class="service-avatar">{{ account.issuer.slice(0, 1).toUpperCase() }}</span>
            <span class="account-copy"><strong>{{ account.issuer }}</strong><small>{{ account.account }}</small><small class="expiry">{{ tr('expires', { days: trashDaysRemaining(account) }) }}</small></span>
            <button class="icon-button" :aria-label="tr('restore')" @click="restoreAccount(account)"><Undo2 :size="19" /></button>
            <button class="icon-button danger-icon" :aria-label="tr('permanentDelete')" @click="permanentlyDelete(account)"><Trash2 :size="18" /></button>
          </article>
        </div>
        <div v-else class="empty-state"><div class="empty-visual"><Trash2 :size="29" /></div><h2>{{ tr('trashEmpty') }}</h2></div>
      </section>
      <nav v-if="view === 'list'" class="primary-tabs" :aria-label="tr('primaryNavigation')">
        <button type="button" :class="{ active: primaryTab === 'vault' }" @click="openVaultTab"><KeyRound :size="21" /><span>{{ tr('vault') }}</span></button>
        <button type="button" :class="{ active: primaryTab === 'generator' }" @click="openGeneratorTab()"><Dices :size="21" /><span>{{ tr('generator') }}</span></button>
        <button type="button" :class="{ active: primaryTab === 'settings' }" @click="openSettingsTab"><Settings :size="21" /><span>{{ tr('settings') }}</span></button>
      </nav>
    </template>

    <div v-if="deleting" class="modal-backdrop" @click.self="deleting = undefined">
      <section class="modal-panel"><h2>{{ tr('deleteTitle') }}</h2><p>{{ tr('deleteDesc') }}</p><div class="modal-actions"><button class="secondary" @click="deleting = undefined">{{ tr('cancel') }}</button><button class="danger" @click="moveToTrash"><Trash2 :size="17" />{{ tr('moveTrash') }}</button></div></section>
    </div>
    <div v-if="showBiometricPassword" class="modal-backdrop" @click.self="showBiometricPassword = false">
      <form class="modal-panel" @submit.prevent="confirmBiometric"><h2>{{ tr('enableBiometric') }}</h2><p>{{ tr('verifyPassword') }}</p><input v-model="biometricPasswordInput" type="password" autofocus /><div class="modal-actions"><button type="button" class="secondary" @click="showBiometricPassword = false">{{ tr('cancel') }}</button><button class="primary" :disabled="biometricBusy"><Fingerprint :size="17" />{{ tr('enableBiometric') }}</button></div></form>
    </div>
    <div v-if="pendingImport.length" class="modal-backdrop" @click.self="pendingImport = []">
      <section class="modal-panel import-panel">
        <h2>{{ tr('importAccounts', { count: pendingImport.length }) }}</h2>
        <p>{{ tr('importAccountsDesc') }}</p>
        <div class="import-list"><div v-for="item in pendingImport" :key="`${item.issuer}:${item.account}`"><strong>{{ item.issuer }}</strong><small>{{ item.account }}</small></div></div>
        <p v-if="importWarnings.length" class="import-warning">{{ importWarnings.join(' · ') }}</p>
        <div class="modal-actions"><button class="secondary" @click="pendingImport = []">{{ tr('cancel') }}</button><button class="primary" @click="confirmImportedAccounts"><Check :size="17" />{{ tr('import') }}</button></div>
      </section>
    </div>
    <div v-if="restoreBackup" class="modal-backdrop" @click.self="closeRestoreBackup">
      <form class="modal-panel backup-action-panel" @submit.prevent="confirmRestoreBackup"><h2>{{ tr('restoreBackup') }}</h2><strong class="backup-action-version">{{ formatBackupDate(restoreBackup.createdAt) }}</strong><p>{{ tr('restoreBackupDesc') }}</p><input v-model="restorePassword" type="password" :placeholder="tr('password')" autofocus /><div class="modal-actions"><button type="button" class="secondary" :disabled="backupBusy" @click="closeRestoreBackup">{{ tr('cancel') }}</button><button class="primary" :disabled="backupBusy || !restorePassword"><Download :size="17" />{{ tr('restore') }}</button></div></form>
    </div>
    <div v-if="deleteBackup" class="modal-backdrop" @click.self="closeDeleteBackup">
      <section class="modal-panel backup-action-panel"><h2>{{ tr('deleteBackup') }}</h2><strong class="backup-action-version">{{ formatBackupDate(deleteBackup.createdAt) }}</strong><p>{{ tr('deleteBackupDesc') }}</p><div class="modal-actions"><button class="secondary" :disabled="backupBusy" @click="closeDeleteBackup">{{ tr('cancel') }}</button><button class="danger" :disabled="backupBusy" @click="confirmDeleteBackup"><Trash2 :size="17" />{{ tr('delete') }}</button></div></section>
    </div>
    <div v-if="showPlaintextWarning" class="modal-backdrop" @click.self="showPlaintextWarning = false">
      <section class="modal-panel"><h2>{{ tr('plaintextWarningTitle') }}</h2><p class="warning-copy">{{ tr('plaintextWarning') }}</p><div class="modal-actions"><button class="secondary" @click="showPlaintextWarning = false">{{ tr('cancel') }}</button><button class="danger" @click="exportPlaintext"><Download :size="17" />{{ tr('exportAnyway') }}</button></div></section>
    </div>
    <div v-if="exportQr" class="modal-backdrop qr-backdrop" @click.self="exportQr = ''">
      <section class="modal-panel qr-panel"><h2>{{ tr('universalQr') }}</h2><p>{{ tr('universalQrDesc') }}</p><img :src="exportQr" :alt="tr('universalQr')" /><div class="modal-actions"><button class="primary" @click="exportQr = ''">{{ tr('done') }}</button></div></section>
    </div>
    <div v-if="showAbout" class="modal-backdrop" @click.self="showAbout = false">
      <section class="modal-panel about-panel" role="dialog" aria-modal="true">
        <div class="about-header"><div><h2>{{ tr('about') }}</h2><p>{{ tr('version', { version: appVersion }) }}</p></div><button class="icon-button" :aria-label="tr('cancel')" @click="showAbout = false"><X :size="19" /></button></div>
        <img src="/icons/icon-128.png" alt="O2FA" class="about-logo" />
        <strong class="about-slogan">{{ tr('slogan') }}</strong>
        <p class="about-description">{{ tr('aboutDesc') }}</p>
        <p class="star-prompt"><Star :size="15" />{{ tr('starPrompt') }}</p>
        <div class="modal-actions"><button class="secondary" @click="showAbout = false">{{ tr('done') }}</button><button class="primary" @click="openGitHub"><Github :size="16" />{{ tr('openGitHub') }}</button></div>
      </section>
    </div>
    <div v-if="availableUpdate" class="modal-backdrop" @click.self="availableUpdate = undefined">
      <section class="modal-panel update-panel" role="dialog" aria-modal="true">
        <div class="about-header"><div><h2>{{ tr('updateAvailable') }}</h2><p>{{ availableUpdate.name }}</p></div><button class="icon-button" :aria-label="tr('cancel')" @click="availableUpdate = undefined"><X :size="19" /></button></div>
        <div class="update-versions"><span>{{ tr('currentVersion', { version: appVersion }) }}</span><ExternalLink :size="18" /><strong>{{ tr('latestVersion', { version: availableUpdate.version }) }}</strong></div>
        <p>{{ tr('updateAvailableDesc') }}</p>
        <div class="modal-actions"><button class="secondary" @click="availableUpdate = undefined">{{ tr('cancel') }}</button><button class="primary" @click="openLatestRelease"><ExternalLink :size="17" />{{ tr('viewRelease') }}</button></div>
      </section>
    </div>
    <transition name="toast"><div v-if="toast" class="toast" :class="{ error: toastError }"><Check v-if="!toastError" :size="17" /><X v-else :size="17" />{{ toast }}</div></transition>
  </main>
</template>
