<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import {
  AlertTriangle,
  Camera,
  Check,
  ChevronLeft,
  Clipboard,
  Cloud,
  Download,
  Dices,
  Eye,
  EyeOff,
  FileJson,
  FileImage,
  FolderSync,
  Github,
  Info,
  KeyRound,
  Link,
  Languages,
  Lock,
  Pencil,
  Plus,
  QrCode,
  RotateCcw,
  RefreshCw,
  Save,
  ScanLine,
  Search,
  Settings,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-vue-next';
import { browser } from 'wxt/browser';
import { fillLoginInPage, fillOtpInPage, inspectAccountPage, type FillResult } from '../../lib/autofill';
import { buildPlaintextExport, plaintextExportFilename } from '../../lib/export';
import { parseBitwardenJson, parseChromeCsv } from '../../lib/credential-import';
import { resolveLocale, translate, type TranslationKey, type TranslationParams } from '../../lib/i18n';
import { LANGUAGE_OPTIONS } from '../../lib/locales';
import { isHotp, isOtpAccount } from '../../lib/account';
import { createGoogleMigrationUri } from '../../lib/migration';
import { advanceHotp, generateOtp, secondsRemaining } from '../../lib/otp';
import { parseOtpAuthUri, parseOtpImport, toOtpAuthUri, type ParsedOtpImport } from '../../lib/otpauth';
import { createQrDataUrl, decodeQrImage } from '../../lib/qr';
import {
  DEFAULT_PASSPHRASE_OPTIONS,
  DEFAULT_PASSWORD_OPTIONS,
  DEFAULT_USERNAME_OPTIONS,
  generatePassphrase,
  generatePassword,
  generateUsername,
  type PassphraseGeneratorOptions,
  type PasswordGeneratorOptions,
  type UsernameGeneratorOptions,
} from '../../lib/password-generator';
import { trashDaysRemaining, withoutExpiredTrash } from '../../lib/trash';
import type { AccountCustomField, AccountType, OtpAccount, ParsedOtpAccount, VaultAccount } from '../../lib/types';
import { matchScore, matchesSearch, pageKeywords, parsePageUrl, suggestedKeyword } from '../../lib/url-match';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type AppSettings, type LockMode } from '../../lib/settings';
import {
  DEFAULT_BACKUP_FILE,
  DEFAULT_BACKUP_FOLDER,
  normalizeBackupProfiles,
  permissionOrigin,
  type BackupProfiles,
  type WebDavBackupConfig,
} from '../../lib/backup';
import {
  createVault,
  hasSession,
  isConfigured,
  loadAccounts,
  lockVault,
  saveAccounts,
  setLockMode,
  unlockVault,
} from '../../lib/vault';

type Phase = 'boot' | 'setup' | 'locked' | 'ready';
type View = 'list' | 'account' | 'bulk' | 'credential-import' | 'trash';
type PrimaryTab = 'vault' | 'generator' | 'settings';
type Modal = 'none' | 'about' | 'camera' | 'export' | 'plaintext-export' | 'delete' | 'backup-restore' | 'backup-delete';
const POPUP_STATE_KEY = 'o2fa.popupState';
const standaloneImageImport = new URLSearchParams(window.location.search).get('mode') === 'image-import';

const phase = ref<Phase>('boot');
const settings = ref<AppSettings>({ ...DEFAULT_SETTINGS });
const view = ref<View>('list');
const primaryTab = ref<PrimaryTab>('vault');
const modal = ref<Modal>('none');
const editingId = ref<string>();
const busy = ref(false);
const password = ref('');
const passwordConfirm = ref('');
const search = ref('');
const accounts = ref<VaultAccount[]>([]);
const codes = ref<Record<string, string>>({});
const tick = ref(Date.now());
const message = ref('');
const messageKind = ref<'ok' | 'error'>('ok');
const activeTabId = ref<number>();
const activeTabUrl = ref<string>();
const exportAccount = ref<OtpAccount>();
const exportAccounts = ref<OtpAccount[]>([]);
const exportingMigration = ref(false);
const deletingAccount = ref<VaultAccount>();
const exportImage = ref('');
const pendingAccounts = ref<ParsedOtpAccount[]>([]);
const pendingWarnings = ref<string[]>([]);
const pendingKeyword = ref('');
const pendingCredentialAccounts = ref<VaultAccount[]>([]);
const pendingCredentialWarnings = ref<string[]>([]);
const pendingCredentialSource = ref<'bitwarden' | 'chrome'>('bitwarden');
const passwordVisible = ref(false);
const generatorMode = ref<'username' | 'password'>('password');
const generatorTarget = ref<'standalone' | 'username' | 'password'>('standalone');
const passwordGeneratorType = ref<'password' | 'passphrase'>('password');
const generatedValue = ref('');
const generatorError = ref('');
const settingsBusy = ref('');
const backupConnected = ref(false);
const backupConfigLocked = ref(false);
const backupProfiles = ref<BackupProfiles>({});
const lastBackup = ref('');
const backupManagerOpen = ref(false);
const restorePassword = ref('');
const backupVersions = ref<Array<{ id: string; createdAt: number }>>([]);
const selectedBackupVersion = ref('');
const deletingBackupVersion = ref('');
const automaticBackupPrompt = ref(false);
const fileInput = ref<HTMLInputElement>();
const bitwardenFileInput = ref<HTMLInputElement>();
const chromeFileInput = ref<HTMLInputElement>();
const videoElement = ref<HTMLVideoElement>();
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let clockTimer: ReturnType<typeof setInterval> | undefined;
let cameraControls: { stop: () => void } | undefined;
const hotpInFlight = new Set<string>();
let popupStateReady = false;
let standalonePickerRequested = false;

interface BackupResponse {
  ok: boolean;
  connected?: boolean;
  locked?: boolean;
  profiles?: BackupProfiles;
  metadata?: { modifiedTime?: string } | null;
  version?: { id: string; createdAt: number };
  versions?: Array<{ id: string; createdAt: number }>;
  restoredAccounts?: number;
  error?: string;
  code?: string;
}

const webDavForm = reactive<WebDavBackupConfig>({
  provider: 'webdav',
  url: '',
  username: '',
  password: '',
  folder: DEFAULT_BACKUP_FOLDER,
  fileName: DEFAULT_BACKUP_FILE,
  autoBackup: false,
});

const addForm = reactive({
  type: 'login' as AccountType,
  issuer: '',
  account: '',
  secret: '',
  algorithm: 'SHA1' as OtpAccount['algorithm'],
  digits: 6 as OtpAccount['digits'],
  period: 30,
  counter: 0,
  notes: '',
  keywords: '',
  password: '',
  customFields: [] as AccountCustomField[],
});
const passwordOptions = reactive<PasswordGeneratorOptions>({ ...DEFAULT_PASSWORD_OPTIONS, length: 12 });
const passphraseOptions = reactive<PassphraseGeneratorOptions>({ ...DEFAULT_PASSPHRASE_OPTIONS });
const usernameOptions = reactive<UsernameGeneratorOptions>({ ...DEFAULT_USERNAME_OPTIONS });

interface PopupSessionState {
  view: View;
  primaryTab?: PrimaryTab;
  generatorTarget?: 'standalone' | 'username' | 'password';
  generatorMode?: 'username' | 'password';
  editingId?: string;
  search: string;
  addForm?: typeof addForm;
  pendingAccounts?: ParsedOtpAccount[];
  pendingWarnings?: string[];
  pendingKeyword?: string;
  webDavForm?: WebDavBackupConfig;
  backupManagerOpen?: boolean;
}

const page = computed(() => parsePageUrl(activeTabUrl.value));
const locale = computed(() => resolveLocale(settings.value.language, browser.i18n.getUILanguage()));
const tr = (key: TranslationKey, params?: TranslationParams) => translate(locale.value, key, params);
const extensionVersion = browser.runtime.getManifest().version;
const editingAccount = computed(() => accounts.value.find((account) => account.id === editingId.value));
const activeAccounts = computed(() => accounts.value.filter((account) => !account.deletedAt));
const otpAccounts = computed(() => activeAccounts.value.filter(isOtpAccount));
const trashedAccounts = computed(() => accounts.value.filter((account) => account.deletedAt));
const filteredAccounts = computed(() =>
  activeAccounts.value
    .filter((account) => matchesSearch(account, search.value))
    .sort((a, b) => matchScore(b, page.value) - matchScore(a, page.value) || a.issuer.localeCompare(b.issuer)),
);
const accountGroups = computed(() => {
  if (search.value.trim() || !page.value) return [{ id: 'results', label: '', accounts: filteredAccounts.value }];
  const matched = filteredAccounts.value.filter((account) => matchScore(account, page.value) > 0);
  if (!matched.length) return [{ id: 'all', label: '', accounts: filteredAccounts.value }];
  const unmatched = filteredAccounts.value.filter((account) => matchScore(account, page.value) === 0);
  return [
    { id: 'matched', label: tr('list.matchedCurrentSite', { host: page.value.hostname }), accounts: matched },
    ...(unmatched.length ? [{ id: 'unmatched', label: tr('list.otherAccounts'), accounts: unmatched }] : []),
  ];
});
const passwordCharacterTypesSelected = computed(() => (
  passwordGeneratorType.value === 'passphrase'
  || passwordOptions.uppercase || passwordOptions.lowercase || passwordOptions.numbers || passwordOptions.special
));

function notify(text: string, kind: 'ok' | 'error' = 'ok') {
  message.value = text;
  messageKind.value = kind;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (message.value = ''), 3000);
}

function openAbout() {
  modal.value = 'about';
}

async function openGitHub() {
  await browser.tabs.create({ url: 'https://github.com/jockiller/O2FA' });
  closeModal();
}

async function initialize() {
  try {
    settings.value = await loadSettings();
    document.documentElement.lang = locale.value;
    const configured = await isConfigured();
    if (!configured) phase.value = 'setup';
    else if (await hasSession()) {
      await setLoadedAccounts(await loadAccounts());
      await refreshCodes();
      phase.value = 'ready';
    } else phase.value = 'locked';

    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    activeTabId.value = tab?.id;
    activeTabUrl.value = tab?.url;
    if (phase.value === 'ready') {
      if (standaloneImageImport) {
        resetAddForm();
        editingId.value = undefined;
        view.value = 'account';
      } else await restorePopupState();
    }
    popupStateReady = phase.value === 'ready';
    if (phase.value === 'ready') void checkRemoteBackupUpdate();
  } catch (error) {
    phase.value = 'locked';
    notify(localizedError(error, 'toast.initFailed'), 'error');
  } finally {
    await nextTick();
    requestStandaloneImagePicker();
  }
}

async function persistPopupState(): Promise<void> {
  if (!popupStateReady || phase.value !== 'ready') return;
  const state: PopupSessionState = {
    view: view.value,
    primaryTab: primaryTab.value,
    generatorTarget: generatorTarget.value,
    generatorMode: generatorMode.value,
    search: search.value,
    ...(view.value === 'account' || generatorTarget.value !== 'standalone' ? {
      ...(editingId.value ? { editingId: editingId.value } : {}),
      addForm: { ...addForm },
    } : {}),
    ...(view.value === 'bulk' ? {
      pendingAccounts: pendingAccounts.value,
      pendingWarnings: pendingWarnings.value,
      pendingKeyword: pendingKeyword.value,
    } : {}),
    ...(primaryTab.value === 'settings' ? {
      webDavForm: { ...webDavForm },
      backupManagerOpen: backupManagerOpen.value,
    } : {}),
  };
  await browser.storage.session.set({ [POPUP_STATE_KEY]: state });
}

async function restorePopupState(): Promise<void> {
  const stored = await browser.storage.session.get(POPUP_STATE_KEY);
  const state = stored[POPUP_STATE_KEY] as Partial<PopupSessionState> | undefined;
  if (!state || typeof state !== 'object') return;
  if (typeof state.search === 'string') search.value = state.search;
  if (state.primaryTab === 'vault' || state.primaryTab === 'generator' || state.primaryTab === 'settings') primaryTab.value = state.primaryTab;
  if (state.generatorMode === 'username' || state.generatorMode === 'password') generatorMode.value = state.generatorMode;
  if ((state.generatorTarget === 'username' || state.generatorTarget === 'password') && state.addForm && typeof state.addForm === 'object') {
    generatorTarget.value = state.generatorTarget;
    Object.assign(addForm, state.addForm);
    editingId.value = typeof state.editingId === 'string' && accounts.value.some((account) => account.id === state.editingId)
      ? state.editingId
      : undefined;
  }

  if (state.view === 'account' && state.addForm && typeof state.addForm === 'object') {
    const editId = typeof state.editingId === 'string' && accounts.value.some((account) => account.id === state.editingId)
      ? state.editingId
      : undefined;
    editingId.value = editId;
    Object.assign(addForm, state.addForm);
    view.value = 'account';
  } else if (state.view === 'bulk' && Array.isArray(state.pendingAccounts) && state.pendingAccounts.length) {
    pendingAccounts.value = state.pendingAccounts;
    pendingWarnings.value = Array.isArray(state.pendingWarnings) ? state.pendingWarnings : [];
    pendingKeyword.value = typeof state.pendingKeyword === 'string' ? state.pendingKeyword : '';
    view.value = 'bulk';
  } else if (primaryTab.value === 'settings') {
    await openSettings();
    if (state.webDavForm && typeof state.webDavForm === 'object') Object.assign(webDavForm, state.webDavForm);
    if (state.backupManagerOpen) {
      backupManagerOpen.value = true;
      await backupRequest('backup:versions');
    }
  } else if (state.view === 'trash') {
    view.value = 'trash';
  } else if (primaryTab.value === 'generator') {
    regenerateCredential();
  }
}

const errorTranslations: Record<string, TranslationKey> = {
  '密码错误或本地仓库已损坏': 'error.invalidPasswordOrVault',
  '主密码至少需要 6 个字符': 'error.passwordTooShort',
  '尚未创建本地仓库': 'error.vaultNotCreated',
  '本地仓库已锁定': 'error.vaultLocked',
  '密钥不能为空': 'error.emptySecret',
  '密钥不是有效的 Base32 编码': 'error.invalidBase32',
  '没有在图片中识别到二维码': 'error.qrNotFound',
  '二维码中没有有效的 otpauth 地址': 'error.noOtpAuthUri',
  '二维码缺少 OTP 密钥': 'error.missingTotpSecret',
  '二维码缺少账号名称': 'error.missingAccountName',
  '仅支持 6 位或 8 位验证码': 'error.unsupportedDigits',
  '验证码周期无效': 'error.invalidPeriod',
  'HOTP 计数器无效': 'error.invalidHotpCounter',
  '迁移二维码的数据编码无效': 'error.invalidMigrationEncoding',
  '不是有效的 Google Authenticator 迁移二维码': 'error.invalidMigrationQr',
  '迁移二维码缺少账户数据': 'error.missingMigrationAccounts',
  '无法解析迁移二维码中的账户数据': 'error.parseMigrationFailed',
  '迁移二维码中没有可导入的 OTP 账户': 'error.noImportableAccounts',
  'invalid-bitwarden-json': 'error.invalidBitwardenJson',
  'encrypted-bitwarden-export': 'error.encryptedBitwardenExport',
  'invalid-chrome-csv': 'error.invalidChromeCsv',
  'no-importable-credentials': 'error.noImportableCredentials',
};

function localizedError(error: unknown, fallback: TranslationKey): string {
  if (!(error instanceof Error)) return tr(fallback);
  const key = errorTranslations[error.message];
  const algorithm = error.message.match(/^不支持 (.+) 摘要算法$/)?.[1];
  if (algorithm) return tr('error.unsupportedAlgorithm', { algorithm });
  return key ? tr(key) : error.message || tr(fallback);
}

function localizedWarning(warning: string): string {
  const importedSkipped = warning.match(/^skipped:(\d+)$/);
  if (importedSkipped) return tr('import.skippedUnsupported', { count: Number(importedSkipped[1]) });
  const invalidTotp = warning.match(/^preserved-invalid-totp:(\d+)$/);
  if (invalidTotp) return tr('import.preservedInvalidTotp', { count: Number(invalidTotp[1]) });
  const skipped = warning.match(/^已跳过 (\d+) 个不受支持的账户/);
  if (skipped) return tr('migration.skippedUnsupported', { count: Number(skipped[1]) });
  const batch = warning.match(/^这是迁移二维码的第 (\d+)\/(\d+) 批/);
  if (batch) return tr('migration.continueBatch', { current: Number(batch[1]), total: Number(batch[2]) });
  return warning;
}

async function setLoadedAccounts(loaded: VaultAccount[]) {
  accounts.value = loaded;
  await purgeExpiredTrash();
}

async function purgeExpiredTrash(now = Date.now()) {
  const retained = withoutExpiredTrash(accounts.value, now);
  if (retained.length === accounts.value.length) return;
  accounts.value = retained;
  await saveAccounts(retained);
}

async function submitPassword() {
  busy.value = true;
  try {
    if (phase.value === 'setup') {
      if (password.value !== passwordConfirm.value) throw new Error(tr('toast.passwordMismatch'));
      await createVault(password.value, settings.value.lockMode);
      accounts.value = [];
    } else {
      await setLoadedAccounts(await unlockVault(password.value, settings.value.lockMode));
    }
    password.value = '';
    passwordConfirm.value = '';
    phase.value = 'ready';
    await refreshCodes();
    void checkRemoteBackupUpdate();
    if (standaloneImageImport) {
      resetAddForm();
      editingId.value = undefined;
      view.value = 'account';
      await nextTick();
      requestStandaloneImagePicker();
    }
  } catch (error) {
    notify(localizedError(error, 'toast.unlockFailed'), 'error');
  } finally {
    busy.value = false;
  }
}

async function lock() {
  popupStateReady = false;
  await browser.storage.session.remove(POPUP_STATE_KEY);
  await lockVault();
  accounts.value = [];
  codes.value = {};
  view.value = 'list';
  primaryTab.value = 'vault';
  phase.value = 'locked';
}

function resetAddForm() {
  Object.assign(addForm, {
    type: 'login', issuer: '', account: '', secret: '', algorithm: 'SHA1', digits: 6, period: 30, counter: 0,
    notes: '', keywords: suggestedKeyword(page.value), password: '', customFields: [],
  });
  passwordVisible.value = false;
}

async function prefillAddFormFromPage() {
  const tabId = activeTabId.value;
  if (!tabId || !page.value) return;
  try {
    const injection = await browser.scripting.executeScript({
      target: { tabId },
      func: inspectAccountPage,
    });
    const details = injection[0]?.result as ReturnType<typeof inspectAccountPage> | undefined;
    if (!details || view.value !== 'account' || editingId.value) return;
    if (!addForm.issuer) addForm.issuer = details.service;
    if (!addForm.account) addForm.account = details.username;
  } catch {
    // Restricted browser pages cannot be inspected; the blank form remains usable.
  }
}

function openAdd() {
  resetAddForm();
  editingId.value = undefined;
  view.value = 'account';
  void prefillAddFormFromPage();
}

function editAccount(account: VaultAccount) {
  Object.assign(addForm, {
    issuer: account.issuer,
    account: account.account,
    secret: isOtpAccount(account) ? account.secret : '',
    type: account.type,
    algorithm: isOtpAccount(account) ? account.algorithm : 'SHA1',
    digits: isOtpAccount(account) ? account.digits : 6,
    period: account.type === 'totp' ? account.period : 30,
    counter: isHotp(account) ? account.counter : 0,
    notes: account.notes,
    keywords: account.keywords.join(', '),
    password: account.password ?? '',
    customFields: (account.customFields ?? []).map((field) => ({ ...field })),
  });
  editingId.value = account.id;
  view.value = 'account';
}

function applyParsed(result: ParsedOtpImport, keyword = '') {
  if (result.accounts.length === 1) {
    Object.assign(addForm, result.accounts[0]);
    addForm.keywords = keyword;
    editingId.value = undefined;
    view.value = 'account';
    if (result.warnings.length) notify(result.warnings.map(localizedWarning).join(locale.value === 'zh-CN' ? '；' : '; '), 'error');
    return;
  }
  pendingAccounts.value = result.accounts;
  pendingWarnings.value = result.warnings;
  pendingKeyword.value = keyword;
  view.value = 'bulk';
}

function addCustomField() {
  addForm.customFields.push({ name: '', value: '' });
}

function removeCustomField(index: number) {
  addForm.customFields.splice(index, 1);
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
    generatorError.value = tr('generator.invalidSettings');
  }
}

function openCredentialGenerator(mode: 'username' | 'password') {
  generatorMode.value = mode;
  generatorTarget.value = mode;
  primaryTab.value = 'generator';
  view.value = 'list';
  regenerateCredential();
}

function selectGeneratorMode(mode: 'username' | 'password') {
  generatorMode.value = mode;
  if (generatorTarget.value !== 'standalone') generatorTarget.value = mode;
  regenerateCredential();
}

function applyGeneratedCredential() {
  if (!generatedValue.value) return;
  const target = generatorTarget.value;
  if (target === 'username') addForm.account = generatedValue.value;
  else if (target === 'password') {
    addForm.password = generatedValue.value;
    passwordVisible.value = true;
  }
  if (target !== 'standalone') {
    generatorTarget.value = 'standalone';
    primaryTab.value = 'vault';
    view.value = 'account';
  }
}

async function copyGeneratedCredential() {
  if (!generatedValue.value) return;
  await navigator.clipboard.writeText(generatedValue.value);
  notify(tr(generatorMode.value === 'username' ? 'toast.usernameCopied' : 'toast.passwordCopied'));
}

async function copyAccountPassword() {
  if (!addForm.password) return;
  await navigator.clipboard.writeText(addForm.password);
  notify(tr('toast.passwordCopied'));
}

async function importFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  busy.value = true;
  try {
    const result = await parseOtpImport(await decodeQrImage(file));
    applyParsed(result);
    notify(tr('toast.recognizedAccounts', { count: result.accounts.length }));
  } catch (error) {
    notify(localizedError(error, 'toast.imageScanFailed'), 'error');
  } finally {
    input.value = '';
    busy.value = false;
  }
}

function chooseCredentialFile(source: 'bitwarden' | 'chrome') {
  (source === 'bitwarden' ? bitwardenFileInput.value : chromeFileInput.value)?.click();
}

async function importCredentialFile(event: Event, source: 'bitwarden' | 'chrome') {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  settingsBusy.value = `import:${source}`;
  try {
    const contents = await file.text();
    const result = source === 'bitwarden' ? parseBitwardenJson(contents) : parseChromeCsv(contents);
    pendingCredentialAccounts.value = result.accounts;
    pendingCredentialWarnings.value = result.warnings;
    pendingCredentialSource.value = source;
    primaryTab.value = 'vault';
    view.value = 'credential-import';
  } catch (error) {
    notify(localizedError(error, 'toast.credentialImportFailed'), 'error');
  } finally {
    input.value = '';
    settingsBusy.value = '';
  }
}

function importIdentity(account: VaultAccount): string {
  const source = account.importMetadata?.source;
  const sourceId = account.importMetadata?.sourceId;
  if (source && sourceId) return `${source}:${sourceId}`;
  return [source ?? '', account.type, account.issuer, account.account, account.password ?? '', account.keywords.join(',')].join('\u0000');
}

async function saveImportedCredentials() {
  busy.value = true;
  try {
    const identities = new Set(accounts.value.map(importIdentity));
    const existingBySource = new Map<string, VaultAccount>(accounts.value.flatMap((account) => {
      const source = account.importMetadata?.source;
      const sourceId = account.importMetadata?.sourceId;
      return source && sourceId && !account.deletedAt ? [[`${source}:${sourceId}`, account] as const] : [];
    }));
    const secrets = new Set(accounts.value.filter(isOtpAccount).map((account) => account.secret));
    const additions: VaultAccount[] = [];
    const updates = new Map<string, VaultAccount>();
    let duplicates = 0;
    for (const account of pendingCredentialAccounts.value) {
      const identity = importIdentity(account);
      const existingSource = account.importMetadata?.sourceId ? existingBySource.get(identity) : undefined;
      if (existingSource) {
        updates.set(existingSource.id, {
          ...account,
          id: existingSource.id,
          createdAt: existingSource.createdAt,
        });
        continue;
      }
      if (identities.has(identity) || (isOtpAccount(account) && secrets.has(account.secret))) {
        duplicates += 1;
        continue;
      }
      identities.add(identity);
      if (isOtpAccount(account)) secrets.add(account.secret);
      additions.push(account);
    }
    if (!additions.length && !updates.size) throw new Error(tr('toast.allAccountsExist'));
    accounts.value = [
      ...accounts.value.map((account) => updates.get(account.id) ?? account),
      ...additions,
    ];
    await saveAccounts(accounts.value);
    await refreshCodes();
    goToList();
    notify(tr(duplicates ? 'toast.accountsImportedWithSkipped' : 'toast.accountsImported', {
      count: additions.length + updates.size,
      skipped: duplicates,
    }));
  } catch (error) {
    notify(localizedError(error, 'toast.credentialImportFailed'), 'error');
  } finally {
    busy.value = false;
  }
}

function requestStandaloneImagePicker() {
  if (!standaloneImageImport || standalonePickerRequested || phase.value !== 'ready') return;
  standalonePickerRequested = true;
  fileInput.value?.click();
}

async function chooseImage() {
  if (import.meta.env.FIREFOX && !standaloneImageImport) {
    await persistPopupState();
    await browser.windows.create({
      url: browser.runtime.getURL('/popup.html?mode=image-import'),
      type: 'popup',
      width: 410,
      height: 650,
    });
    return;
  }
  standalonePickerRequested = true;
  fileInput.value?.click();
}

async function scanCurrentPage() {
  busy.value = true;
  try {
    const dataUrl = await browser.tabs.captureVisibleTab(undefined, { format: 'png' });
    const result = await parseOtpImport(await decodeQrImage(dataUrl));
    applyParsed(result, suggestedKeyword(page.value));
    notify(tr('toast.recognizedPageAccounts', { count: result.accounts.length }));
  } catch (error) {
    notify(localizedError(error, 'toast.pageQrNotFound'), 'error');
  } finally {
    busy.value = false;
  }
}

async function openCamera() {
  modal.value = 'camera';
  await nextTick();
  try {
    const { BrowserQRCodeReader } = await import('@zxing/browser');
    const reader = new BrowserQRCodeReader();
    cameraControls = await reader.decodeFromVideoDevice(undefined, videoElement.value!, async (result) => {
      if (!result) return;
      try {
        const parsed = await parseOtpImport(result.getText());
        applyParsed(parsed);
        stopCamera();
        notify(tr('toast.recognizedAccounts', { count: parsed.accounts.length }));
      } catch (error) {
        notify(localizedError(error, 'toast.unsupportedQr'), 'error');
      }
    });
  } catch {
    modal.value = 'none';
    notify(tr('toast.cameraUnavailable'), 'error');
  }
}

function stopCamera() {
  cameraControls?.stop();
  cameraControls = undefined;
  if (modal.value === 'camera') modal.value = 'none';
}

async function saveAccount() {
  busy.value = true;
  try {
    const existing = editingId.value ? accounts.value.find((item) => item.id === editingId.value) : undefined;
    const common = {
      id: existing?.id ?? crypto.randomUUID(),
      issuer: addForm.issuer.trim(),
      account: addForm.account.trim(),
      notes: addForm.notes.trim(),
      keywords: addForm.keywords.split(',').map((value) => value.trim().toLowerCase()).filter(Boolean),
      password: addForm.password,
      customFields: addForm.customFields
        .map((field) => ({
          name: field.name.trim(),
          value: field.value,
          ...(Number.isInteger(field.type) ? { type: field.type } : {}),
        }))
        .filter((field) => field.name || field.value),
      passkeys: existing?.passkeys ?? [],
      ...(existing?.importMetadata ? { importMetadata: existing.importMetadata } : {}),
      createdAt: existing?.createdAt ?? Date.now(),
      ...(existing?.deletedAt ? { deletedAt: existing.deletedAt } : {}),
    };
    let account: VaultAccount;
    if (addForm.type === 'login') {
      account = { ...common, type: 'login', password: addForm.password };
    } else {
      const input: OtpAccount = addForm.type === 'hotp'
        ? { ...common, secret: addForm.secret, algorithm: addForm.algorithm, digits: addForm.digits, type: 'hotp', counter: addForm.counter }
        : { ...common, secret: addForm.secret, algorithm: addForm.algorithm, digits: addForm.digits, type: 'totp', period: addForm.period };
      const parsed = parseOtpAuthUri(toOtpAuthUri(input));
      if (accounts.value.some((item) => item.id !== editingId.value && isOtpAccount(item) && item.secret === parsed.secret)) {
        throw new Error(tr('toast.duplicateSecret'));
      }
      account = { ...common, ...parsed };
    }
    accounts.value = existing
      ? accounts.value.map((item) => item.id === existing.id ? account : item)
      : [...accounts.value, account];
    await saveAccounts(accounts.value);
    await refreshCodes();
    const wasEditing = Boolean(existing);
    goToList();
    notify(tr(wasEditing ? 'toast.accountUpdated' : 'toast.accountSaved'));
  } catch (error) {
    notify(localizedError(error, 'toast.saveFailed'), 'error');
  } finally {
    busy.value = false;
  }
}

async function saveBulkAccounts() {
  busy.value = true;
  try {
    const knownSecrets = new Set(accounts.value.filter(isOtpAccount).map((account) => account.secret));
    const additions: OtpAccount[] = [];
    for (const parsed of pendingAccounts.value) {
      if (knownSecrets.has(parsed.secret)) continue;
      knownSecrets.add(parsed.secret);
      additions.push({
        ...parsed,
        id: crypto.randomUUID(),
        notes: '',
        keywords: pendingKeyword.value.split(',').map((value) => value.trim().toLowerCase()).filter(Boolean),
        password: '',
        customFields: [],
        createdAt: Date.now(),
      });
    }
    if (!additions.length) throw new Error(tr('toast.allAccountsExist'));
    accounts.value = [...accounts.value, ...additions];
    await saveAccounts(accounts.value);
    await refreshCodes();
    const skipped = pendingAccounts.value.length - additions.length;
    goToList();
    notify(tr(skipped ? 'toast.accountsImportedWithSkipped' : 'toast.accountsImported', { count: additions.length, skipped }));
  } catch (error) {
    notify(localizedError(error, 'toast.bulkImportFailed'), 'error');
  } finally {
    busy.value = false;
  }
}

async function refreshCodes(now = Date.now()) {
  const entries = await Promise.all(otpAccounts.value.map(async (account) => {
    try {
      return [account.id, await generateOtp(account, now)] as const;
    } catch {
      return [account.id, '------'] as const;
    }
  }));
  codes.value = Object.fromEntries(entries);
}

async function advanceHotpCounter(account: OtpAccount) {
  if (!isHotp(account)) return;
  accounts.value = accounts.value.map((item) => item.id === account.id ? advanceHotp(account) : item);
  await saveAccounts(accounts.value);
  await refreshCodes();
}

async function copyCode(account: VaultAccount) {
  if (!isOtpAccount(account)) {
    await copyStoredPassword(account);
    return;
  }
  if (isHotp(account) && hotpInFlight.has(account.id)) return;
  if (isHotp(account)) hotpInFlight.add(account.id);
  try {
    const code = await generateOtp(account);
    await navigator.clipboard.writeText(code);
    await advanceHotpCounter(account);
    notify(tr('toast.codeCopied'));
  } catch (error) {
    notify(localizedError(error, 'toast.autofillFailed'), 'error');
  } finally {
    hotpInFlight.delete(account.id);
  }
}

async function copyStoredPassword(account: VaultAccount) {
  if (!account.password) return;
  await navigator.clipboard.writeText(account.password);
  notify(tr('toast.passwordCopied'));
}

async function copyUsername(account: VaultAccount) {
  await navigator.clipboard.writeText(account.account);
  notify(tr('toast.usernameCopied'));
}

async function autofill(account: VaultAccount) {
  if (!activeTabId.value) return notify(tr('toast.tabUnavailable'), 'error');
  if (isOtpAccount(account) && account.password) {
    try {
      const injection = await browser.scripting.executeScript({
        target: { tabId: activeTabId.value },
        func: fillLoginInPage,
        args: [account.account, account.password],
      });
      const result = injection[0]?.result as FillResult | undefined;
      if (result?.ok) {
        notify(tr('autofill.filled'));
        return;
      }
      if (result?.reason === 'ambiguous') {
        notify(tr('autofill.ambiguous'), 'error');
        return;
      }
    } catch {
      notify(tr('toast.autofillNotAllowed'), 'error');
      return;
    }
  }
  if (!isOtpAccount(account)) {
    try {
      const injection = await browser.scripting.executeScript({
        target: { tabId: activeTabId.value },
        func: fillLoginInPage,
        args: [account.account, account.password],
      });
      const result = injection[0]?.result as FillResult | undefined;
      notify(result ? tr(`autofill.${result.reason}` as TranslationKey) : tr('toast.autofillFailed'), result?.ok ? 'ok' : 'error');
    } catch {
      notify(tr('toast.autofillNotAllowed'), 'error');
    }
    return;
  }
  if (isHotp(account) && hotpInFlight.has(account.id)) return;
  if (isHotp(account)) hotpInFlight.add(account.id);
  try {
    const code = await generateOtp(account);
    const injection = await browser.scripting.executeScript({
      target: { tabId: activeTabId.value },
      func: fillOtpInPage,
      args: [code],
    });
    const result = injection[0]?.result as FillResult | undefined;
    if (result?.ok) await advanceHotpCounter(account);
    notify(result ? tr(`autofill.${result.reason}` as TranslationKey) : tr('toast.autofillFailed'), result?.ok ? 'ok' : 'error');
  } catch (error) {
    notify(localizedError(error, 'toast.autofillNotAllowed'), 'error');
  } finally {
    hotpInFlight.delete(account.id);
  }
}

async function associateCurrentDomain(account: VaultAccount) {
  const keywords = pageKeywords(page.value);
  if (!page.value || !keywords.length) return notify(tr('toast.noAssociableHost'), 'error');
  try {
    const rule = keywords.join(' ');
    accounts.value = accounts.value.map((item) => item.id === account.id
      ? { ...item, keywords: item.keywords.includes(rule) ? item.keywords : [...item.keywords, rule] }
      : item);
    await saveAccounts(accounts.value);
    notify(tr('toast.associatedHost', { host: page.value.hostname }));
  } catch (error) {
    notify(localizedError(error, 'toast.associateFailed'), 'error');
  }
}

async function openExport(account: OtpAccount) {
  exportAccounts.value = [account];
  exportAccount.value = account;
  exportingMigration.value = false;
  exportImage.value = await createQrDataUrl(toOtpAuthUri(account));
  modal.value = 'export';
}

async function openAllQrExport() {
  if (!otpAccounts.value.length) return;
  exportAccounts.value = [...otpAccounts.value];
  exportAccount.value = otpAccounts.value[0];
  exportingMigration.value = true;
  exportImage.value = await createQrDataUrl(createGoogleMigrationUri(otpAccounts.value), 640);
  modal.value = 'export';
}

function openPlaintextExport() {
  if (!activeAccounts.value.length) return;
  modal.value = 'plaintext-export';
}

function downloadPlaintextFile() {
  const now = Date.now();
  const contents = JSON.stringify(buildPlaintextExport(activeAccounts.value, now), null, 2);
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = plaintextExportFilename(now);
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  closeModal();
  notify(tr('export.fileSuccess'));
}

function openDelete(account: VaultAccount) {
  deletingAccount.value = account;
  modal.value = 'delete';
}

async function moveToTrash(account: VaultAccount) {
  accounts.value = accounts.value.map((item) => item.id === account.id ? { ...item, deletedAt: Date.now() } : item);
  await saveAccounts(accounts.value);
  await refreshCodes();
  modal.value = 'none';
  deletingAccount.value = undefined;
  goToList();
  notify(tr('toast.movedToTrash'));
}

async function permanentlyDelete(account: VaultAccount) {
  const wasTrashed = Boolean(account.deletedAt);
  accounts.value = accounts.value.filter((item) => item.id !== account.id);
  await saveAccounts(accounts.value);
  await refreshCodes();
  modal.value = 'none';
  deletingAccount.value = undefined;
  if (!wasTrashed) goToList();
  notify(tr('toast.deletedPermanently'));
}

async function restoreAccount(account: VaultAccount) {
  accounts.value = accounts.value.map((item) => {
    if (item.id !== account.id) return item;
    const { deletedAt: _deletedAt, ...restored } = item;
    return restored;
  });
  await saveAccounts(accounts.value);
  await refreshCodes();
  notify(tr('toast.restored'));
}

function trashExpiryLabel(account: VaultAccount): string {
  return tr('trash.expiresInDays', { days: trashDaysRemaining(account) });
}

async function openSettings() {
  settings.value = await loadSettings();
  primaryTab.value = 'settings';
  view.value = 'list';
  try {
    const response = await browser.runtime.sendMessage({ type: 'backup:config:get' }) as BackupResponse;
    backupConfigLocked.value = Boolean(response.locked);
    backupProfiles.value = normalizeBackupProfiles(response.profiles);
    const webdav = backupProfiles.value.webdav;
    if (webdav?.provider === 'webdav') Object.assign(webDavForm, webdav);
    await refreshBackupStatus();
  } catch {
    backupConnected.value = false;
  }
}

function openGeneratorTab() {
  primaryTab.value = 'generator';
  view.value = 'list';
  regenerateCredential();
}

function openVaultTab() {
  primaryTab.value = 'vault';
  view.value = generatorTarget.value === 'standalone' ? 'list' : 'account';
  generatorTarget.value = 'standalone';
}

async function checkRemoteBackupUpdate() {
  if (standaloneImageImport) return;
  try {
    const configResponse = await browser.runtime.sendMessage({ type: 'backup:config:get' }) as BackupResponse;
    const config = normalizeBackupProfiles(configResponse.profiles).webdav;
    if (!config || configResponse.locked) return;
    backupProfiles.value = { webdav: config };
    Object.assign(webDavForm, config);
    const response = await browser.runtime.sendMessage({ type: 'backup:versions' }) as BackupResponse;
    const latest = response.ok ? response.versions?.[0] : undefined;
    if (!latest || latest.id === config.lastKnownVersion || latest.createdAt <= (config.lastKnownBackupAt ?? 0)) return;
    backupVersions.value = response.versions ?? [];
    selectedBackupVersion.value = latest.id;
    restorePassword.value = '';
    automaticBackupPrompt.value = true;
    modal.value = 'backup-restore';
  } catch {
    // Startup synchronization checks stay silent when the server is unavailable.
  }
}

async function updateLanguage() {
  settings.value = await saveSettings({ language: settings.value.language });
  document.documentElement.lang = locale.value;
  notify(tr('settings.saved'));
}

async function updateLockMode(lockMode: LockMode) {
  const previous = settings.value.lockMode;
  settings.value.lockMode = lockMode;
  try {
    await setLockMode(lockMode);
    settings.value = await loadSettings();
    notify(tr('settings.saved'));
  } catch (error) {
    settings.value.lockMode = previous;
    notify(error instanceof Error && error.message === '请先解锁安全仓库' ? tr('settings.unlockFirst') : tr('toast.saveFailed'), 'error');
  }
}

function currentBackupConfig(): WebDavBackupConfig {
  return { ...webDavForm };
}

const backupConfigValid = computed(() => Boolean(webDavForm.url));

async function refreshBackupStatus() {
  const response = await browser.runtime.sendMessage({
    type: 'backup:status',
  }) as BackupResponse;
  backupConnected.value = Boolean(response.connected);
}

async function ensureBackupPermission(config: WebDavBackupConfig): Promise<boolean> {
  try {
    const origin = permissionOrigin(config);
    return browser.permissions.request({ origins: [origin] });
  } catch {
    notify(tr('backup.invalidEndpoint'), 'error');
    return false;
  }
}

async function backupRequest(
  type: 'backup:connect' | 'backup:upload' | 'backup:versions' | 'backup:restore' | 'backup:delete-version' | 'backup:disconnect' | 'backup:auto:set',
  password?: string,
  versionId?: string,
) {
  settingsBusy.value = type;
  try {
    const config = currentBackupConfig();
    if (type !== 'backup:disconnect' && !(await ensureBackupPermission(config))) return;
    const response = await browser.runtime.sendMessage({
      type,
      config,
      ...(password ? { password } : {}),
      ...(versionId ? { versionId } : {}),
    }) as BackupResponse;
    if (!response.ok) {
      if (response.code === 'backup_not_found') throw new Error(tr('backup.noBackup'));
      if (response.code === 'not_configured') throw new Error(tr('backup.notConfigured'));
      if (response.error === '密码错误或本地仓库已损坏') throw new Error(tr('error.invalidPasswordOrVault'));
      if (response.error === '本地仓库已锁定') throw new Error(tr('settings.unlockFirst'));
      throw new Error(type === 'backup:restore' || type === 'backup:versions' ? tr('backup.restoreFailed') : tr('backup.failed'));
    }
    if (response.connected !== undefined) backupConnected.value = response.connected;
    if (response.version) lastBackup.value = new Date(response.version.createdAt).toISOString();
    else if (response.metadata?.modifiedTime) lastBackup.value = response.metadata.modifiedTime;
    if (type === 'backup:versions') {
      backupVersions.value = response.versions ?? [];
      if (!backupVersions.value.length) throw new Error(tr('backup.noBackup'));
    }
    if (type === 'backup:connect') notify(tr('backup.connected'));
    if (type === 'backup:upload') {
      if (response.version && backupManagerOpen.value) {
        backupVersions.value = [
          response.version,
          ...backupVersions.value.filter((item) => item.id !== response.version!.id),
        ];
      }
      notify(tr('backup.success', {
        version: response.version ? formatBackupVersion(response.version.createdAt) : '',
      }));
    }
    if (type === 'backup:disconnect') notify(tr('backup.disconnectSuccess'));
    if (type === 'backup:delete-version') {
      backupVersions.value = response.versions ?? [];
      deletingBackupVersion.value = '';
      modal.value = 'none';
      selectedBackupVersion.value = '';
      restorePassword.value = '';
      lastBackup.value = backupVersions.value[0]
        ? new Date(backupVersions.value[0].createdAt).toISOString()
        : '';
      notify(tr('backup.deleteVersionSuccess'));
    }
    if (type === 'backup:auto:set') notify(tr(config.autoBackup ? 'backup.autoEnabled' : 'backup.autoDisabled'));
    if (type === 'backup:restore') {
      popupStateReady = false;
      await browser.storage.session.remove(POPUP_STATE_KEY);
      backupManagerOpen.value = false;
      restorePassword.value = '';
      backupVersions.value = [];
      selectedBackupVersion.value = '';
      modal.value = 'none';
      automaticBackupPrompt.value = false;
      phase.value = 'locked';
      accounts.value = [];
      codes.value = {};
      view.value = 'list';
      notify(tr('backup.restoredAccounts', { count: response.restoredAccounts ?? 0 }));
    }
  } catch (error) {
    if (type === 'backup:versions') backupManagerOpen.value = false;
    notify(error instanceof Error ? error.message : tr(type === 'backup:restore' || type === 'backup:versions' ? 'backup.restoreFailed' : 'backup.failed'), 'error');
  } finally {
    settingsBusy.value = '';
  }
}

async function toggleBackupManager() {
  if (backupManagerOpen.value) {
    backupManagerOpen.value = false;
    restorePassword.value = '';
    backupVersions.value = [];
    selectedBackupVersion.value = '';
    deletingBackupVersion.value = '';
    return;
  }
  backupManagerOpen.value = true;
  await backupRequest('backup:versions');
}

function selectVersionToRestore(versionId: string) {
  automaticBackupPrompt.value = false;
  selectedBackupVersion.value = versionId;
  deletingBackupVersion.value = '';
  restorePassword.value = '';
  modal.value = 'backup-restore';
}

function selectVersionToDelete(versionId: string) {
  deletingBackupVersion.value = versionId;
  selectedBackupVersion.value = '';
  restorePassword.value = '';
  modal.value = 'backup-delete';
}

function backupVersionTime(versionId: string): string {
  const version = backupVersions.value.find((item) => item.id === versionId);
  return version ? formatBackupVersion(version.createdAt) : '';
}

function formatBackupVersion(createdAt: number): string {
  return new Intl.DateTimeFormat(locale.value, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(createdAt));
}

function formatBackupTime(): string {
  if (!lastBackup.value) return tr('backup.neverBackedUp');
  const time = new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(lastBackup.value));
  return tr('backup.lastBackup', { time });
}

async function closeModal() {
  if (
    (modal.value === 'backup-delete' && settingsBusy.value === 'backup:delete-version')
    || (modal.value === 'backup-restore' && settingsBusy.value === 'backup:restore')
  ) return;
  if (modal.value === 'backup-restore' && automaticBackupPrompt.value) {
    const version = backupVersions.value.find((item) => item.id === selectedBackupVersion.value);
    if (version) {
      webDavForm.lastKnownBackupAt = Math.max(webDavForm.lastKnownBackupAt ?? 0, version.createdAt);
      if (backupProfiles.value.webdav) backupProfiles.value.webdav.lastKnownBackupAt = webDavForm.lastKnownBackupAt;
      await browser.runtime.sendMessage({ type: 'backup:seen', seenAt: version.createdAt }).catch(() => undefined);
    }
  }
  automaticBackupPrompt.value = false;
  stopCamera();
  modal.value = 'none';
  exportImage.value = '';
  exportAccount.value = undefined;
  exportAccounts.value = [];
  exportingMigration.value = false;
  deletingAccount.value = undefined;
  deletingBackupVersion.value = '';
  selectedBackupVersion.value = '';
  restorePassword.value = '';
}

function goToList() {
  stopCamera();
  modal.value = 'none';
  view.value = 'list';
  primaryTab.value = 'vault';
  backupManagerOpen.value = false;
  restorePassword.value = '';
  backupVersions.value = [];
  selectedBackupVersion.value = '';
  deletingBackupVersion.value = '';
  settingsBusy.value = '';
  editingId.value = undefined;
  resetAddForm();
  pendingAccounts.value = [];
  pendingWarnings.value = [];
  pendingKeyword.value = '';
  pendingCredentialAccounts.value = [];
  pendingCredentialWarnings.value = [];
  deletingAccount.value = undefined;
  generatorTarget.value = 'standalone';
}

watch(tick, async () => {
  await purgeExpiredTrash(tick.value);
  await refreshCodes(tick.value);
});

watch(
  () => ({
    view: view.value,
    primaryTab: primaryTab.value,
    editingId: editingId.value,
    search: search.value,
    addForm: { ...addForm },
    pendingAccounts: pendingAccounts.value,
    pendingWarnings: pendingWarnings.value,
    pendingKeyword: pendingKeyword.value,
    webDavForm: { ...webDavForm },
    backupManagerOpen: backupManagerOpen.value,
  }),
  () => void persistPopupState(),
  { deep: true },
);

onMounted(() => {
  initialize();
  clockTimer = setInterval(() => (tick.value = Date.now()), 1000);
});

onBeforeUnmount(() => {
  void persistPopupState();
  clearInterval(clockTimer);
  clearTimeout(toastTimer);
  cameraControls?.stop();
});
</script>

<template>
  <main class="shell">
    <section v-if="phase === 'boot'" key="boot" class="center-state">
      <div class="brand-mark"><img src="/icons/icon-48.png" alt="" /></div>
      <p>{{ tr('boot.openingVault') }}</p>
    </section>

    <section v-else-if="primaryTab === 'settings'" key="settings" class="tab-view settings-view" :class="{ 'without-tabs': phase !== 'ready' }">
      <header class="page-header">
        <button v-if="phase !== 'ready'" class="icon-button" :aria-label="tr('common.back')" @click="openVaultTab"><ChevronLeft :size="19" /></button>
        <div class="page-header-copy"><h2>{{ tr('settings.title') }}</h2><p>{{ tr('settings.description') }}</p></div>
      </header>
      <div class="settings-content">
        <section class="popup-settings-section">
          <div class="popup-section-heading"><ShieldCheck :size="18" /><div><strong>{{ tr('settings.lockPolicyTitle') }}</strong><small>{{ tr('settings.lockPolicyDescription') }}</small></div></div>
          <div class="popup-segmented">
            <button :class="{ active: settings.lockMode === 'browser-restart' }" @click="updateLockMode('browser-restart')"><Lock :size="14" />{{ tr('settings.lockOnBrowserRestart') }}</button>
            <button :class="{ active: settings.lockMode === 'never' }" @click="updateLockMode('never')">{{ tr('settings.neverExpire') }}</button>
          </div>
          <div v-if="settings.lockMode === 'never'" class="settings-notice warning"><AlertTriangle :size="15" />{{ tr('settings.neverExpireWarning') }}</div>
        </section>

        <section class="popup-settings-section drive-settings">
          <div class="popup-section-heading"><Cloud :size="18" /><div><strong>{{ tr('backup.title') }}</strong><small>{{ tr('backup.description') }}</small></div></div>
          <div class="settings-notice"><ShieldCheck :size="15" />{{ tr('backup.encryptionNote') }}</div>
          <div class="provider-form form-grid">
            <label class="full">{{ tr('backup.webdavUrl') }}<input v-model="webDavForm.url" type="url" placeholder="https://dav.example.com/dav" spellcheck="false" /></label>
            <label>{{ tr('backup.username') }}<input v-model="webDavForm.username" autocomplete="username" /></label>
            <label>{{ tr('backup.password') }}<input v-model="webDavForm.password" type="password" autocomplete="current-password" /></label>
            <label class="full">{{ tr('backup.folder') }}<input v-model="webDavForm.folder" placeholder="o2fa" spellcheck="false" /><small>{{ tr('backup.folderHelp') }}</small></label>
            <label class="check-row full"><input v-model="webDavForm.autoBackup" type="checkbox" :disabled="Boolean(settingsBusy)" @change="backupRequest('backup:auto:set')" /><span>{{ tr('backup.autoOnChange') }}</span></label>
          </div>
          <div v-if="backupConfigLocked" class="settings-notice warning"><Lock :size="15" />{{ tr('backup.unlockToLoadConfig') }}</div>
          <div class="settings-drive-row"><span class="connection-state" :class="{ connected: backupConnected }"><i></i>{{ backupConnected ? tr('backup.connected') : tr('backup.notConnected') }}</span></div>
          <div class="settings-backup-status">{{ formatBackupTime() }}</div>
          <div class="settings-actions">
            <button v-if="!backupConnected" class="primary" :disabled="Boolean(settingsBusy) || !backupConfigValid" @click="backupRequest('backup:connect')"><Cloud :size="15" />{{ tr('backup.connect') }}</button>
            <button v-else class="secondary" :disabled="Boolean(settingsBusy)" @click="backupRequest('backup:disconnect')"><X :size="15" />{{ tr('backup.disconnect') }}</button>
            <button class="primary" :disabled="Boolean(settingsBusy) || !backupConfigValid" @click="backupRequest('backup:upload')"><RefreshCw :size="15" :class="{ spinning: settingsBusy === 'backup:upload' }" />{{ settingsBusy === 'backup:upload' ? tr('backup.inProgress') : tr('backup.backupNow') }}</button>
            <button v-if="backupConnected" class="secondary" :disabled="Boolean(settingsBusy) || !backupConfigValid" @click="toggleBackupManager"><FolderSync :size="15" />{{ tr('backup.manage') }}</button>
          </div>
          <div v-if="backupManagerOpen" class="backup-manager">
            <div class="backup-manager-heading"><strong>{{ tr('backup.managerTitle') }}</strong><button class="icon-button" :title="tr('common.close')" :aria-label="tr('common.close')" @click="toggleBackupManager"><X :size="15" /></button></div>
            <div v-if="backupVersions.length" class="backup-version-list">
              <div v-for="version in backupVersions" :key="version.id" class="backup-version-row">
                <div><strong>{{ formatBackupVersion(version.createdAt) }}</strong><small>{{ version.id }}</small></div>
                <div class="backup-version-actions"><button class="secondary" :disabled="Boolean(settingsBusy)" @click="selectVersionToRestore(version.id)"><RotateCcw :size="14" />{{ tr('backup.restoreVersion') }}</button><button class="icon-button danger-icon" :title="tr('backup.deleteVersion')" :aria-label="tr('backup.deleteVersion')" :disabled="Boolean(settingsBusy)" @click="selectVersionToDelete(version.id)"><Trash2 :size="15" /></button></div>
              </div>
            </div>
            <p v-else class="backup-manager-empty">{{ tr('backup.noVersions') }}</p>
          </div>
        </section>

        <section class="popup-settings-section import-settings">
          <div class="popup-section-heading"><Upload :size="18" /><div><strong>{{ tr('import.credentialsTitle') }}</strong><small>{{ tr('import.credentialsDescription') }}</small></div></div>
          <div class="settings-notice"><Lock :size="15" />{{ tr('import.localOnly') }}</div>
          <div class="settings-actions import-actions">
            <button class="secondary" :disabled="phase !== 'ready' || Boolean(settingsBusy)" @click="chooseCredentialFile('bitwarden')"><FileJson :size="15" />{{ tr('import.bitwardenButton') }}</button>
            <button class="secondary" :disabled="phase !== 'ready' || Boolean(settingsBusy)" @click="chooseCredentialFile('chrome')"><Upload :size="15" />{{ tr('import.chromeButton') }}</button>
          </div>
          <input ref="bitwardenFileInput" class="visually-hidden" type="file" accept=".json,application/json" @change="importCredentialFile($event, 'bitwarden')" />
          <input ref="chromeFileInput" class="visually-hidden" type="file" accept=".csv,text/csv" @change="importCredentialFile($event, 'chrome')" />
        </section>

        <section class="popup-settings-section export-settings">
          <div class="popup-section-heading"><Download :size="18" /><div><strong>{{ tr('export.dataTitle') }}</strong><small>{{ tr('export.dataDescription') }}</small></div></div>
          <div class="settings-actions export-actions">
            <button class="secondary" :disabled="phase !== 'ready' || !activeAccounts.length" @click="openPlaintextExport"><FileJson :size="15" />{{ tr('export.fileButton') }}</button>
            <button class="primary" :disabled="phase !== 'ready' || !otpAccounts.length" @click="openAllQrExport"><QrCode :size="15" />{{ tr('export.allQrButton') }}</button>
          </div>
          <small class="export-count">{{ tr('export.activeAccountCount', { count: activeAccounts.length }) }}</small>
        </section>

        <section class="popup-settings-section">
          <div class="popup-section-heading"><Languages :size="18" /><div><strong>{{ tr('settings.languageTitle') }}</strong><small>{{ tr('settings.languageDescription') }}</small></div></div>
          <select v-model="settings.language" @change="updateLanguage"><option value="auto">{{ tr('settings.languageAuto') }}</option><option v-for="option in LANGUAGE_OPTIONS" :key="option.value" :value="option.value">{{ option.label }}</option></select>
        </section>
        <button class="about-entry" type="button" @click="openAbout"><Info :size="15" />{{ tr('about.entry', { version: extensionVersion }) }}</button>
      </div>
    </section>

    <section v-else-if="phase === 'setup' || phase === 'locked'" key="auth" class="auth-view">
      <div class="brand-lockup">
        <div class="brand-mark"><img src="/icons/icon-48.png" alt="" /></div>
        <div><h1>O2FA</h1><p>{{ tr('brand.slogan') }}</p></div>
      </div>
      <div class="auth-copy">
        <h2>{{ tr(phase === 'setup' ? 'auth.createTitle' : 'auth.unlockTitle') }}</h2>
        <p v-if="phase === 'setup'">{{ tr('auth.createDescription') }}</p>
        <p v-else>{{ tr('auth.unlockDescription') }}</p>
      </div>
      <form class="form-stack" @submit.prevent="submitPassword">
        <label>{{ tr('auth.masterPassword') }}<input v-model="password" type="password" autocomplete="current-password" minlength="6" required autofocus /></label>
        <label v-if="phase === 'setup'">{{ tr('auth.confirmPassword') }}<input v-model="passwordConfirm" type="password" autocomplete="new-password" minlength="6" required /></label>
        <button class="primary wide" :disabled="busy" type="submit">
          <KeyRound :size="17" />{{ tr(phase === 'setup' ? 'auth.createAndEnter' : 'auth.unlock') }}
        </button>
      </form>
      <p class="local-note"><Lock :size="14" />{{ tr('auth.localEncryptionNote') }}</p>
    </section>

    <section v-else-if="view === 'account'" key="account" class="page-view">
        <header class="page-header">
          <button class="icon-button" :aria-label="tr('nav.backToAccounts')" @click="goToList"><ChevronLeft :size="19" /></button>
          <div class="page-header-copy"><h2>{{ tr(editingId ? 'account.editTitle' : 'account.addEntryTitle') }}</h2><p>{{ tr(editingId ? 'account.editDescription' : 'account.addEntryDescription') }}</p></div>
          <button v-if="editingAccount && isOtpAccount(editingAccount)" class="icon-button" :title="tr('export.title')" :aria-label="tr('export.title')" @click="openExport(editingAccount)"><Download :size="17" /></button>
        </header>
        <div class="page-content">
          <template v-if="!editingId">
            <div class="import-grid">
              <button :disabled="busy" @click="scanCurrentPage"><ScanLine :size="20" /><span><strong>{{ tr('import.scanCurrentPage') }}</strong><small>{{ tr('import.scanCurrentPageDescription') }}</small></span></button>
              <button type="button" :disabled="busy" @click="chooseImage"><FileImage :size="20" /><span><strong>{{ tr('import.chooseImage') }}</strong><small>{{ tr('import.chooseImageDescription') }}</small></span></button>
              <button :disabled="busy" @click="openCamera"><Camera :size="20" /><span><strong>{{ tr('import.useCamera') }}</strong><small>{{ tr('import.useCameraDescription') }}</small></span></button>
              <input ref="fileInput" class="visually-hidden" type="file" accept="image/*" @change="importFile" />
            </div>
            <div class="divider"><span>{{ tr('account.info') }}</span></div>
          </template>
          <form class="form-grid" @submit.prevent="saveAccount">
            <label>{{ tr('account.serviceName') }}<input v-model="addForm.issuer" required :placeholder="tr('account.servicePlaceholder')" /></label>
            <label>{{ tr('account.accountName') }}<span class="input-with-actions account-input-actions"><input v-model="addForm.account" required placeholder="name@example.com" /><button type="button" class="inline-icon-button" :title="tr('generator.username')" :aria-label="tr('generator.username')" @click="openCredentialGenerator('username')"><Dices :size="17" /></button></span></label>
            <label class="full">{{ tr('account.accountType') }}<select v-model="addForm.type"><option value="login">{{ tr('account.passwordOnly') }}</option><option value="totp">TOTP</option><option value="hotp">HOTP</option></select></label>
            <label v-if="addForm.type !== 'login'" class="full">{{ tr('account.secret') }}<input v-model="addForm.secret" required autocomplete="off" spellcheck="false" :placeholder="tr('account.secretPlaceholder')" /></label>
            <label v-if="addForm.type !== 'login'">{{ tr('account.algorithm') }}<select v-model="addForm.algorithm"><option value="SHA1">SHA-1</option><option value="SHA256">SHA-256</option><option value="SHA512">SHA-512</option></select></label>
            <label v-if="addForm.type !== 'login'">{{ tr('account.digits') }}<select v-model.number="addForm.digits"><option :value="6">{{ tr('account.digitCount', { count: 6 }) }}</option><option :value="8">{{ tr('account.digitCount', { count: 8 }) }}</option></select></label>
            <label v-if="addForm.type === 'totp'">{{ tr('account.periodSeconds') }}<input v-model.number="addForm.period" type="number" min="5" max="300" required /></label>
            <label v-else-if="addForm.type === 'hotp'">{{ tr('account.counter') }}<input v-model.number="addForm.counter" type="number" min="0" max="9007199254740991" required /></label>
            <div class="full account-password-section">
              <label>{{ tr('account.password') }}
                <span class="input-with-actions">
                  <input v-model="addForm.password" :type="passwordVisible ? 'text' : 'password'" autocomplete="new-password" :placeholder="tr('common.optional')" />
                  <button type="button" class="inline-icon-button" :title="tr(passwordVisible ? 'account.hidePassword' : 'account.showPassword')" :aria-label="tr(passwordVisible ? 'account.hidePassword' : 'account.showPassword')" @click="passwordVisible = !passwordVisible"><EyeOff v-if="passwordVisible" :size="16" /><Eye v-else :size="16" /></button>
                  <button type="button" class="inline-icon-button" :disabled="!addForm.password" :title="tr('account.copyPassword')" :aria-label="tr('account.copyPassword')" @click="copyAccountPassword"><Clipboard :size="16" /></button>
                  <button type="button" class="inline-icon-button" :title="tr('account.generatePassword')" :aria-label="tr('account.generatePassword')" @click="openCredentialGenerator('password')"><Dices :size="17" /></button>
                </span>
              </label>
            </div>
            <div class="full custom-fields-section">
              <div class="field-section-heading"><span><strong>{{ tr('account.customFields') }}</strong><small>{{ tr('account.customFieldsHelp') }}</small></span><button type="button" class="secondary compact-button" @click="addCustomField"><Plus :size="15" />{{ tr('account.addField') }}</button></div>
              <div v-for="(field, index) in addForm.customFields" :key="index" class="custom-field-row">
                <input v-model="field.name" :aria-label="tr('account.fieldName')" :placeholder="tr('account.fieldName')" />
                <input v-model="field.value" :aria-label="tr('account.fieldValue')" :placeholder="tr('account.fieldValue')" />
                <button type="button" class="icon-button danger-icon" :title="tr('account.removeField')" :aria-label="tr('account.removeField')" @click="removeCustomField(index)"><Trash2 :size="15" /></button>
              </div>
            </div>
            <label class="full">{{ tr('account.matchRules') }}<input v-model="addForm.keywords" :placeholder="tr('account.matchRulesPlaceholder')" /><small>{{ tr('account.matchRulesHelp') }}</small></label>
            <label class="full">{{ tr('account.notes') }}<textarea v-model="addForm.notes" rows="3" :placeholder="tr('common.optional')"></textarea></label>
            <div class="page-actions account-form-actions full">
              <button v-if="editingAccount" type="button" class="danger-button" @click="openDelete(editingAccount)"><Trash2 :size="16" />{{ tr('account.delete') }}</button>
              <span class="form-submit-actions"><button type="button" class="secondary" @click="goToList">{{ tr('common.cancel') }}</button><button class="primary" :disabled="busy" type="submit"><Check :size="16" />{{ tr(editingId ? 'account.saveChanges' : 'account.saveNew') }}</button></span>
            </div>
          </form>
        </div>
      </section>

    <section v-else-if="view === 'bulk'" key="bulk" class="page-view">
        <header class="page-header">
          <button class="icon-button" :aria-label="tr('nav.backToAdd')" @click="view = 'account'"><ChevronLeft :size="19" /></button>
          <div><h2>{{ tr('import.bulkTitle') }}</h2><p>{{ tr('import.accountsRecognized', { count: pendingAccounts.length }) }}</p></div>
        </header>
        <div class="page-content bulk-page-content">
          <div v-if="pendingWarnings.length" class="warning"><ShieldCheck :size="17" /><span>{{ pendingWarnings.map(localizedWarning).join(locale === 'zh-CN' ? '；' : '; ') }}</span></div>
          <div class="bulk-list">
            <div v-for="account in pendingAccounts" :key="`${account.issuer}:${account.account}:${account.secret}`" class="bulk-account">
              <span class="service-avatar">{{ account.issuer.slice(0, 1).toUpperCase() }}</span>
              <span><strong>{{ account.issuer }}</strong><small>{{ account.account }}</small></span>
            </div>
          </div>
          <div class="page-actions"><button class="secondary" @click="goToList">{{ tr('common.cancel') }}</button><button class="primary" :disabled="busy" @click="saveBulkAccounts"><Check :size="16" />{{ tr('import.importAccounts', { count: pendingAccounts.length }) }}</button></div>
        </div>
      </section>

    <section v-else-if="view === 'credential-import'" key="credential-import" class="page-view">
      <header class="page-header">
        <button class="icon-button" :aria-label="tr('common.cancel')" @click="goToList"><ChevronLeft :size="19" /></button>
        <div class="page-header-copy"><h2>{{ tr('import.previewTitle') }}</h2><p>{{ tr('import.previewDescription', { count: pendingCredentialAccounts.length, source: pendingCredentialSource === 'bitwarden' ? 'Bitwarden' : 'Chrome' }) }}</p></div>
      </header>
      <div class="page-content bulk-page-content">
        <div class="settings-notice"><ShieldCheck :size="15" />{{ tr('import.preservationSummary', {
          fields: pendingCredentialAccounts.reduce((count, account) => count + (account.customFields?.length ?? 0), 0),
          passkeys: pendingCredentialAccounts.reduce((count, account) => count + (account.passkeys?.length ?? 0), 0),
        }) }}</div>
        <div v-if="pendingCredentialWarnings.length" class="warning"><AlertTriangle :size="17" /><span>{{ pendingCredentialWarnings.map(localizedWarning).join(locale === 'zh-CN' ? '；' : '; ') }}</span></div>
        <div class="bulk-list">
          <div v-for="account in pendingCredentialAccounts" :key="account.id" class="bulk-account">
            <span class="service-avatar">{{ account.issuer.slice(0, 1).toUpperCase() }}</span>
            <span><strong>{{ account.issuer }}</strong><small>{{ account.account || tr('import.noUsername') }}</small></span>
          </div>
        </div>
        <div class="page-actions"><button class="secondary" @click="goToList">{{ tr('common.cancel') }}</button><button class="primary" :disabled="busy" @click="saveImportedCredentials"><Check :size="16" />{{ tr('import.confirmCredentials', { count: pendingCredentialAccounts.length }) }}</button></div>
      </div>
    </section>

    <section v-else-if="view === 'trash'" key="trash" class="page-view">
        <header class="page-header">
          <button class="icon-button" :aria-label="tr('nav.backToAccounts')" @click="goToList"><ChevronLeft :size="19" /></button>
          <div class="page-header-copy"><h2>{{ tr('trash.title') }}</h2><p>{{ tr('trash.retentionDescription') }}</p></div>
        </header>
        <div class="page-content trash-page-content">
          <div v-if="trashedAccounts.length" class="warning"><Trash2 :size="17" /><span>{{ tr('trash.warning') }}</span></div>
          <div v-if="trashedAccounts.length" class="trash-list">
            <article v-for="account in trashedAccounts" :key="account.id" class="trash-account">
              <span class="service-avatar">{{ account.issuer.slice(0, 1).toUpperCase() }}</span>
              <span class="trash-account-copy"><strong>{{ account.issuer }}</strong><small>{{ account.account }}</small><small class="expiry-copy">{{ trashExpiryLabel(account) }}</small></span>
              <span class="trash-actions">
                <button class="icon-button" :title="tr('trash.restore')" :aria-label="tr('trash.restore')" @click="restoreAccount(account)"><RotateCcw :size="16" /></button>
                <button class="icon-button danger-icon" :title="tr('trash.deletePermanently')" :aria-label="tr('trash.deletePermanently')" @click="openDelete(account)"><Trash2 :size="16" /></button>
              </span>
            </article>
          </div>
          <div v-else class="empty-state trash-empty"><div class="empty-visual"><Trash2 :size="30" /></div><h2>{{ tr('trash.emptyTitle') }}</h2><p>{{ tr('trash.emptyDescription') }}</p></div>
        </div>
      </section>

    <section v-else-if="primaryTab === 'generator'" key="generator" class="tab-view generator-view">
      <header class="page-header"><div class="page-header-copy"><h2>{{ tr('generator.title') }}</h2><p>{{ tr('generator.description') }}</p></div></header>
      <div class="generator-tab-content">
        <div class="generator-tabs" role="tablist">
          <button type="button" :class="{ active: generatorMode === 'username' }" @click="selectGeneratorMode('username')">{{ tr('generator.username') }}</button>
          <button type="button" :class="{ active: generatorMode === 'password' }" @click="selectGeneratorMode('password')">{{ tr('generator.password') }}</button>
        </div>
        <div class="generator-result">
          <code>{{ generatedValue || tr('generator.invalidSettings') }}</code>
          <button class="icon-button" :disabled="!generatedValue" :title="tr('generator.regenerate')" :aria-label="tr('generator.regenerate')" @click="regenerateCredential"><RefreshCw :size="16" /></button>
          <button class="icon-button" :disabled="!generatedValue" :title="tr('generator.copy')" :aria-label="tr('generator.copy')" @click="copyGeneratedCredential"><Clipboard :size="16" /></button>
        </div>
        <p v-if="generatorError" class="generator-error">{{ generatorError }}</p>
        <div v-if="generatorMode === 'username'" class="generator-settings">
          <label class="check-setting"><input v-model="usernameOptions.capitalize" type="checkbox" @change="regenerateCredential" />{{ tr('generator.capitalize') }}</label>
          <label class="check-setting"><input v-model="usernameOptions.includeNumber" type="checkbox" @change="regenerateCredential" />{{ tr('generator.includeNumber') }}</label>
        </div>
        <div v-else class="generator-settings">
          <label class="full">{{ tr('generator.passwordType') }}<select v-model="passwordGeneratorType" @change="regenerateCredential"><option value="password">{{ tr('generator.randomPassword') }}</option><option value="passphrase">{{ tr('generator.passphrase') }}</option></select></label>
          <template v-if="passwordGeneratorType === 'password'">
            <label>{{ tr('account.passwordLength') }}<input v-model.number="passwordOptions.length" type="number" min="8" max="128" @input="regenerateCredential" /></label>
            <label>{{ tr('generator.minNumbers') }}<input v-model.number="passwordOptions.minNumbers" type="number" min="0" max="9" @input="regenerateCredential" /></label>
            <label>{{ tr('generator.minSpecial') }}<input v-model.number="passwordOptions.minSpecial" type="number" min="0" max="9" @input="regenerateCredential" /></label>
            <label class="check-setting"><input v-model="passwordOptions.uppercase" type="checkbox" @change="regenerateCredential" />{{ tr('account.uppercase') }}</label>
            <label class="check-setting"><input v-model="passwordOptions.lowercase" type="checkbox" @change="regenerateCredential" />{{ tr('account.lowercase') }}</label>
            <label class="check-setting"><input v-model="passwordOptions.numbers" type="checkbox" @change="regenerateCredential" />{{ tr('account.numbers') }}</label>
            <label class="check-setting"><input v-model="passwordOptions.special" type="checkbox" @change="regenerateCredential" />{{ tr('account.special') }}</label>
            <label class="check-setting"><input v-model="passwordOptions.avoidAmbiguous" type="checkbox" @change="regenerateCredential" />{{ tr('account.avoidAmbiguous') }}</label>
          </template>
          <template v-else>
            <label>{{ tr('generator.wordCount') }}<input v-model.number="passphraseOptions.words" type="number" min="3" max="20" @input="regenerateCredential" /></label>
            <label>{{ tr('generator.separator') }}<input v-model="passphraseOptions.separator" maxlength="10" @input="regenerateCredential" /></label>
            <label class="check-setting"><input v-model="passphraseOptions.capitalize" type="checkbox" @change="regenerateCredential" />{{ tr('generator.capitalize') }}</label>
            <label class="check-setting"><input v-model="passphraseOptions.includeNumber" type="checkbox" @change="regenerateCredential" />{{ tr('generator.includeNumber') }}</label>
          </template>
        </div>
        <button class="primary generator-primary-action" :disabled="!generatedValue || (generatorMode === 'password' && !passwordCharacterTypesSelected)" @click="generatorTarget === 'standalone' ? copyGeneratedCredential() : applyGeneratedCredential()"><Clipboard v-if="generatorTarget === 'standalone'" :size="15" /><Check v-else :size="15" />{{ tr(generatorTarget === 'standalone' ? 'generator.copy' : 'generator.use') }}</button>
      </div>
    </section>

    <section v-else key="list" class="main-view">
        <header class="topbar">
          <button class="brand-mini" type="button" :title="tr('about.title')" :aria-label="tr('about.title')" @click="openAbout"><img src="/icons/icon-32.png" alt="" /><strong>O2FA</strong></button>
          <div class="top-actions">
            <button class="icon-button" :title="tr('nav.openTrashWithCount', { count: trashedAccounts.length })" :aria-label="tr('nav.openTrash')" @click="view = 'trash'"><Trash2 :size="17" /></button>
            <button class="icon-button" :title="tr('nav.lock')" :aria-label="tr('nav.lock')" @click="lock"><Lock :size="17" /></button>
            <button class="icon-button dark" :title="tr('nav.addAccount')" :aria-label="tr('nav.addAccount')" @click="openAdd"><Plus :size="18" /></button>
          </div>
        </header>

        <div class="search-box">
          <Search :size="17" />
          <input v-model="search" type="search" :placeholder="tr('list.searchPlaceholder')" :aria-label="tr('list.searchLabel')" />
          <button v-if="search" class="clear-search" :aria-label="tr('list.clearSearch')" @click="search = ''"><X :size="15" /></button>
        </div>

        <section v-if="filteredAccounts.length" class="account-list" :class="{ grouped: accountGroups.some((group) => group.label) }">
          <div v-for="group in accountGroups" :key="group.id" class="account-group">
            <div v-if="group.label" class="account-group-heading"><strong>{{ group.label }}</strong><span>{{ group.accounts.length }}</span></div>
          <article v-for="account in group.accounts" :key="account.id" class="account-row" :class="{ matched: matchScore(account, page) > 0 }">
            <div class="account-main">
              <button class="account-identity" type="button" :title="tr('account.edit')" :aria-label="tr('account.edit')" @click="editAccount(account)">
                <span class="service-avatar">{{ account.issuer.slice(0, 1).toUpperCase() }}</span>
                <span class="account-copy"><strong>{{ account.issuer }}</strong><small>{{ account.account }}</small></span>
              </button>
              <div v-if="isOtpAccount(account) && account.password" class="combined-copy-block">
                <button class="combined-code" type="button" :title="tr('account.copyCode')" :aria-label="tr('account.copyCode')" @click="copyCode(account)"><b>{{ codes[account.id] }}</b><i v-if="account.type === 'totp'" :style="{ '--progress': `${(secondsRemaining(account.period, tick) / account.period) * 100}%` }"></i><small v-else>#{{ account.counter }}</small></button>
                <span class="credential-copy-row">
                  <button type="button" :title="tr('account.copyUsername')" :aria-label="tr('account.copyUsername')" @click="copyUsername(account)"><Clipboard :size="10" />{{ tr('account.copyUsernameShort') }}</button>
                  <button type="button" :title="tr('account.copyPassword')" :aria-label="tr('account.copyPassword')" @click="copyStoredPassword(account)"><Clipboard :size="10" />{{ tr('account.copyPasswordShort') }}</button>
                </span>
              </div>
              <button v-else-if="isOtpAccount(account)" class="code-block" type="button" :title="tr('account.copyCode')" :aria-label="tr('account.copyCode')" @click="copyCode(account)"><b>{{ codes[account.id] }}</b><i v-if="account.type === 'totp'" :style="{ '--progress': `${(secondsRemaining(account.period, tick) / account.period) * 100}%` }"></i><small v-else class="hotp-counter">#{{ account.counter }}</small></button>
              <div v-else class="credential-copy-block">
                <button type="button" :title="tr('account.copyUsername')" :aria-label="tr('account.copyUsername')" @click="copyUsername(account)"><Clipboard :size="11" /><span>{{ tr('account.copyUsernameShort') }}</span></button>
                <button type="button" :disabled="!account.password" :title="tr('account.copyPassword')" :aria-label="tr('account.copyPassword')" @click="copyCode(account)"><Clipboard :size="11" /><span>{{ tr('account.copyPasswordShort') }}</span></button>
              </div>
            </div>
            <div class="account-actions" :class="{ 'login-actions': !isOtpAccount(account) }">
              <button v-if="isOtpAccount(account)" :title="tr('account.copyCode')" @click="copyCode(account)"><Clipboard :size="15" />{{ tr('account.copy') }}</button>
              <button class="fill-action" :title="tr('account.fillCurrentPage')" @click="autofill(account)"><Zap :size="15" />{{ tr('account.autofill') }}</button>
              <button :title="tr('account.associateCurrentDomain')" :aria-label="tr('account.associateCurrentDomain')" @click="associateCurrentDomain(account)"><Link :size="15" /></button>
              <button :title="tr('account.edit')" :aria-label="tr('account.edit')" @click="editAccount(account)"><Pencil :size="15" /></button>
            </div>
          </article>
          </div>
        </section>

        <section v-else class="empty-state">
          <div class="empty-visual"><ScanLine :size="34" /></div>
          <h2>{{ tr(activeAccounts.length ? 'list.noMatchTitle' : 'list.emptyTitle') }}</h2>
          <p>{{ tr(activeAccounts.length ? 'list.noMatchDescription' : 'list.emptyDescription') }}</p>
          <button v-if="!activeAccounts.length" class="primary" @click="openAdd"><Plus :size="17" />{{ tr('nav.addAccount') }}</button>
        </section>
    </section>

    <nav v-if="phase === 'ready' && view === 'list'" class="primary-tabs" :aria-label="tr('nav.primary')">
      <button type="button" :class="{ active: primaryTab === 'vault' }" @click="openVaultTab"><KeyRound :size="18" /><span>{{ tr('nav.vault') }}</span></button>
      <button type="button" :class="{ active: primaryTab === 'generator' }" @click="openGeneratorTab"><Dices :size="18" /><span>{{ tr('nav.generator') }}</span></button>
      <button type="button" :class="{ active: primaryTab === 'settings' }" @click="openSettings"><Settings :size="18" /><span>{{ tr('nav.settings') }}</span></button>
    </nav>

    <Transition name="toast">
      <div v-if="message" class="toast" :class="messageKind"><Check v-if="messageKind === 'ok'" :size="16" /><X v-else :size="16" />{{ message }}</div>
    </Transition>

    <div v-if="modal !== 'none'" class="modal-backdrop" @click.self="closeModal">
      <section v-if="modal === 'about'" class="modal-panel about-panel" aria-modal="true" role="dialog">
        <header class="modal-header"><div><h2>{{ tr('about.title') }}</h2><p>{{ tr('about.version', { version: extensionVersion }) }}</p></div><button class="icon-button" :aria-label="tr('common.close')" @click="closeModal"><X :size="18" /></button></header>
        <img src="/icons/icon-128.png" alt="O2FA" class="about-logo" />
        <strong class="about-slogan">{{ tr('brand.slogan') }}</strong>
        <p class="about-description">{{ tr('about.description') }}</p>
        <p class="star-prompt"><Star :size="14" />{{ tr('about.starPrompt') }}</p>
        <div class="modal-actions"><button class="secondary" @click="closeModal">{{ tr('common.done') }}</button><button class="primary" @click="openGitHub"><Github :size="15" />{{ tr('about.github') }}</button></div>
      </section>

      <section v-else-if="modal === 'camera'" class="modal-panel camera-panel" aria-modal="true" role="dialog">
        <header class="modal-header"><div><h2>{{ tr('import.cameraTitle') }}</h2><p>{{ tr('import.cameraDescription') }}</p></div><button class="icon-button" :aria-label="tr('common.back')" @click="stopCamera"><ChevronLeft :size="18" /></button></header>
        <div class="camera-frame"><video ref="videoElement" autoplay muted playsinline></video><span></span></div>
      </section>

      <section v-else-if="modal === 'export' && exportAccount" class="modal-panel export-panel" aria-modal="true" role="dialog">
        <header class="modal-header"><div><h2>{{ tr(exportingMigration ? 'export.allQrTitle' : 'export.title') }}</h2><p>{{ exportingMigration ? tr('export.activeAccountCount', { count: exportAccounts.length }) : `${exportAccount.issuer} · ${exportAccount.account}` }}</p></div><button class="icon-button" :aria-label="tr('common.close')" @click="closeModal"><X :size="18" /></button></header>
        <div class="warning"><ShieldCheck :size="17" /><span>{{ tr(exportingMigration ? 'export.allQrWarning' : 'export.warning') }}</span></div>
        <img :src="exportImage" :alt="tr(exportingMigration ? 'export.allQrAlt' : 'export.qrAlt')" class="export-qr" />
        <div class="modal-actions"><button class="primary" @click="closeModal">{{ tr('common.done') }}</button></div>
      </section>

      <section v-else-if="modal === 'plaintext-export'" class="modal-panel export-file-panel" aria-modal="true" role="dialog">
        <header class="modal-header"><div><h2>{{ tr('export.fileConfirmTitle') }}</h2><p>{{ tr('export.activeAccountCount', { count: activeAccounts.length }) }}</p></div><button class="icon-button" :aria-label="tr('common.close')" @click="closeModal"><X :size="18" /></button></header>
        <div class="warning plaintext-warning"><AlertTriangle :size="17" /><span>{{ tr('export.fileWarning') }}</span></div>
        <div class="modal-actions"><button class="secondary" @click="closeModal">{{ tr('common.cancel') }}</button><button class="danger-button" @click="downloadPlaintextFile"><Download :size="15" />{{ tr('export.fileConfirm') }}</button></div>
      </section>

      <section v-else-if="modal === 'delete' && deletingAccount" class="modal-panel delete-panel" aria-modal="true" role="dialog">
        <header class="modal-header"><div><h2>{{ tr(deletingAccount.deletedAt ? 'delete.permanentTitle' : 'delete.title') }}</h2><p>{{ deletingAccount.issuer }} · {{ deletingAccount.account }}</p></div><button class="icon-button" :aria-label="tr('common.close')" @click="closeModal"><X :size="18" /></button></header>
        <div class="warning"><Trash2 :size="17" /><span>{{ tr(deletingAccount.deletedAt ? 'delete.permanentDescription' : 'delete.description') }}</span></div>
        <div class="modal-actions delete-actions">
          <button class="secondary" @click="closeModal">{{ tr('common.cancel') }}</button>
          <button class="danger-button" @click="permanentlyDelete(deletingAccount)"><Trash2 :size="15" />{{ tr('trash.deletePermanently') }}</button>
          <button v-if="!deletingAccount.deletedAt" class="primary" @click="moveToTrash(deletingAccount)"><Trash2 :size="15" />{{ tr('delete.moveToTrash') }}</button>
        </div>
      </section>

      <form v-else-if="modal === 'backup-restore' && selectedBackupVersion" class="modal-panel backup-action-panel" aria-modal="true" role="dialog" @submit.prevent="backupRequest('backup:restore', restorePassword, selectedBackupVersion)">
        <header class="modal-header"><div><h2>{{ tr('backup.confirmRestoreTitle') }}</h2><p>{{ backupVersionTime(selectedBackupVersion) }}</p></div><button type="button" class="icon-button" :disabled="Boolean(settingsBusy)" :aria-label="tr('common.close')" @click="closeModal"><X :size="18" /></button></header>
        <div class="warning"><RotateCcw :size="17" /><span>{{ tr('backup.confirmRestoreVersion', { version: backupVersionTime(selectedBackupVersion) }) }}</span></div>
        <label>{{ tr('backup.restorePassword') }}<input v-model="restorePassword" type="password" autocomplete="current-password" minlength="6" autofocus /></label>
        <div class="modal-actions">
          <button type="button" class="secondary" :disabled="Boolean(settingsBusy)" @click="closeModal">{{ tr('common.cancel') }}</button>
          <button class="primary" :disabled="restorePassword.length < 6 || Boolean(settingsBusy)" type="submit"><RotateCcw :size="15" />{{ settingsBusy === 'backup:restore' ? tr('backup.restoreInProgress') : tr('backup.confirmRestore') }}</button>
        </div>
      </form>

      <section v-else-if="modal === 'backup-delete' && deletingBackupVersion" class="modal-panel delete-panel" aria-modal="true" role="dialog">
        <header class="modal-header"><div><h2>{{ tr('backup.deleteVersionTitle') }}</h2><p>{{ backupVersionTime(deletingBackupVersion) }}</p></div><button class="icon-button" :disabled="Boolean(settingsBusy)" :aria-label="tr('common.close')" @click="closeModal"><X :size="18" /></button></header>
        <div class="warning"><Trash2 :size="17" /><span>{{ tr('backup.deleteVersionDescription', { version: backupVersionTime(deletingBackupVersion) }) }}</span></div>
        <div class="modal-actions">
          <button class="secondary" :disabled="Boolean(settingsBusy)" @click="closeModal">{{ tr('common.cancel') }}</button>
          <button class="danger-button" :disabled="Boolean(settingsBusy)" @click="backupRequest('backup:delete-version', undefined, deletingBackupVersion)"><Trash2 :size="15" />{{ settingsBusy === 'backup:delete-version' ? tr('backup.deleteInProgress') : tr('backup.confirmDelete') }}</button>
        </div>
      </section>

    </div>
  </main>
</template>
