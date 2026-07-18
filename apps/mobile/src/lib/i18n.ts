import { messages as es } from './translations/es';
import { messages as fr } from './translations/fr';
import { messages as de } from './translations/de';
import { messages as ja } from './translations/ja';
import { messages as ko } from './translations/ko';
import { messages as ru } from './translations/ru';
import { messages as ptBR } from './translations/pt-BR';
import { localeFromLanguageTag, type LanguagePreference, type Locale } from '../../../extension/lib/locales';

export type { Locale } from '../../../extension/lib/locales';

const baseMessages = {
  'zh-CN': {
    slogan: '验证码 一个就够了', opening: '正在打开安全仓库...', createTitle: '创建本地安全仓库',
    unlockTitle: '解锁安全仓库', createDesc: '主密码不会上传，遗失后无法找回。', unlockDesc: '输入主密码访问保存在此设备上的账号。',
    password: '主密码', confirm: '确认主密码', create: '创建并进入', unlock: '解锁', biometricUnlock: '使用生物识别解锁',
    encrypted: '使用 AES-256-GCM 加密并仅保存在此设备', search: '搜索服务或账号', noMatch: '没有找到匹配账号',
    empty: '添加你的第一个账户', emptyDesc: '保存登录密码、OTP URI，或同时保存两者', add: '添加账号', edit: '编辑账号',
    service: '服务名称', account: '账号', secret: 'OTP URI', type: '验证码类型', algorithm: '算法', digits: '位数', period: '周期（秒）', counter: '当前计数器', notes: '备注',
    matchRules: '域名或 IP 匹配规则', matchRulesPlaceholder: '例如 gmail google, 192.168.1.10', matchRulesHelp: '多条规则用英文逗号分隔；同一条内的关键词需同时匹配',
    accountType: '账户类型', accountPassword: '登录密码', passwordOnly: '仅密码', optional: '可选', showPassword: '显示密码', hidePassword: '隐藏密码', copyPassword: '复制密码', copyPasswordShort: '密码', passwordCopied: '密码已复制', generatePassword: '打开密码生成器',
    passwordLength: '密码长度', uppercase: '大写字母', lowercase: '小写字母', numbers: '数字', special: '特殊字符', avoidAmbiguous: '排除易混淆字符', generate: '生成',
    primaryNavigation: '主导航', vault: '密码库', generator: '生成器', generatorUsername: '用户名', generatorPassword: '密码', generateUsername: '生成用户名',
    usernameCopied: '用户名已复制', generatorInvalid: '生成器设置无效', regenerate: '重新生成', useGenerated: '使用', passwordType: '密码类型', randomPassword: '随机密码', passphrase: '密码短语',
    minNumbers: '最少数字', minSpecial: '最少特殊字符', wordCount: '单词数量', separator: '分隔符', capitalize: '首字母大写', includeNumber: '包含数字', copyUsernameShort: '用户名',
    customFields: '自定义字段', customFieldsHelp: '记录恢复码、安全问题等额外信息', addField: '添加字段', fieldName: '字段名称', fieldValue: '字段值', removeField: '移除字段',
    save: '保存', cancel: '取消', copy: '复制', copied: '验证码已复制', settings: '设置', trash: '回收站', lock: '锁定', back: '返回',
    about: '关于 O2FA', aboutEntry: '关于 O2FA · v{version}', version: '版本 {version}', aboutDesc: '安全、简洁且本地优先的双重验证器。',
    starPrompt: '如果 O2FA 对你有帮助，欢迎在 GitHub 给我们一个 Star。', openGitHub: '打开 GitHub',
    delete: '删除', deleteTitle: '删除这个账号？', deleteDesc: '账号会移入回收站，7 天后自动永久删除。', moveTrash: '移入回收站',
    restore: '恢复', permanentDelete: '永久删除', trashEmpty: '回收站为空', expires: '{days} 天后自动删除',
    security: '安全', biometric: '生物识别', biometricDesc: '使用设备指纹或人脸快速解锁', biometricUnavailable: '此设备未配置可用的生物识别',
    autofill: '自动填充', autofillDesc: '在其他应用和浏览器中填充用户名与密码', autofillEnabled: 'O2FA 已设为系统自动填充服务', autofillDisabled: '尚未启用 O2FA 自动填充', autofillUnsupported: '此设备不支持 Android 自动填充', enableAutofill: '启用自动填充', manageAutofill: '管理自动填充', autofillOpenFailed: '无法打开系统自动填充设置', autofillRequest: '来自自动填充请求', autofillSource: '来源：{source}', fillOnly: '仅填充', associateFill: '关联并填充', autofillNoAccount: '请选择一个账户后继续',
    lockPolicy: '锁定策略', lockPolicyDesc: '选择安全仓库何时需要重新解锁。', lockOnRestart: '应用重启时锁定', neverExpire: '永不过期',
    neverExpireWarning: '此模式会在本机保存解锁密钥，仅建议用于受信设备。', lockPolicyFailed: '无法更新锁定策略',
    enableBiometric: '启用生物识别', disableBiometric: '关闭生物识别', verifyPassword: '输入主密码以启用生物识别', language: '语言',
    followSystem: '跟随系统', chinese: '中文', english: 'English', saved: '设置已保存', invalidPassword: '主密码错误或仓库已损坏',
    passwordShort: '主密码至少需要 6 个字符', passwordMismatch: '两次输入的密码不一致', required: '请填写服务、账号，以及登录密码或有效的 OTP URI', invalidCounter: 'HOTP 计数器必须是非负整数',
    accountSaved: '账号已保存', moved: '账号已移入回收站', restored: '账号已恢复', deleted: '账号已永久删除', bioFailed: '生物识别失败',
    bioSaveFailed: '系统验证成功，但生物识别凭据保存失败', scanQr: '扫码添加', selectImage: '选择图片', qrLoaded: '二维码内容已填入',
    qrScanFailed: '无法扫描或解析二维码', cameraPermissionDenied: '需要相机权限才能扫码，请在系统设置中允许 O2FA 使用相机', qrImageFailed: '图片中没有可识别的验证码二维码', importAccounts: '导入 {count} 个账号',
    importAccountsDesc: '确认后会将这些账号加入当前安全仓库。', import: '导入', accountsImported: '账号已导入',
    cloudBackup: '云端备份', cloudBackupDesc: '使用主密码加密后上传，备份服务无法读取其中的账号。', webdavUrl: 'WebDAV 地址',
    backupFolder: '备份文件夹', username: '用户名', webdavPassword: 'WebDAV 密码', saveBackupSettings: '保存备份设置', backupNow: '立即备份', manageBackups: '管理备份',
    autoBackup: '账号变更后自动备份', autoBackupEnabled: '已开启账号变更自动备份', autoBackupDisabled: '已关闭账号变更自动备份', autoBackupComplete: '账号变更已自动备份', autoBackupFailed: '账号已保存，但自动备份失败',
    remoteBackupHint: '点击“管理备份”加载云端版本。', webdavRequired: '请输入有效的 WebDAV 地址', backupListLoaded: '云端备份已加载',
    backupComplete: '加密备份已上传', backupFailed: '无法访问 WebDAV 备份', restoreBackup: '恢复此版本', deleteBackup: '删除备份',
    restoreBackupDesc: '输入该备份对应的主密码。恢复会替换当前仓库。', deleteBackupDesc: '此操作会从云端永久删除该备份版本。',
    backupRestored: '备份已恢复', backupDeleted: '云端备份已删除', restoreFailed: '备份无效、密码错误或下载失败',
    export: '2FA 数据导出', exportDesc: '导出明文文件，或生成包含全部验证码账号的通用迁移二维码。', exportFile: '导出文件', universalQr: '通用二维码',
    plaintextWarningTitle: '导出明文账户数据？', plaintextWarning: '导出文件包含所有验证码密钥、登录密码和自定义字段。任何获得该文件的人都能读取这些信息，请妥善保管。',
    exportAnyway: '仍然导出', exportSaved: '已保存到下载目录：{file}', exportFailed: '导出失败', nothingToExport: '没有可导出的账号', universalQrDesc: '可使用支持 Google Authenticator 迁移格式的客户端扫描。', done: '完成',
    checkUpdates: '检查更新', currentVersion: '当前版本 {version}', latestVersion: '最新版本 {version}', checkNow: '立即检查', checkingUpdates: '正在检查...', alreadyLatest: '当前已是最新版本 {version}', updateCheckFailed: '无法检查更新', updateAvailable: '发现新版本', updateAvailableDesc: '前往 GitHub Releases 查看更新说明并下载安装包。', viewRelease: '查看新版本',
  },
  en: {
    slogan: 'one for 2fa', opening: 'Opening secure vault...', createTitle: 'Create a local secure vault',
    unlockTitle: 'Unlock secure vault', createDesc: 'Your master password is never uploaded and cannot be recovered.', unlockDesc: 'Enter your master password to access accounts on this device.',
    password: 'Master password', confirm: 'Confirm master password', create: 'Create and continue', unlock: 'Unlock', biometricUnlock: 'Unlock with biometrics',
    encrypted: 'Encrypted with AES-256-GCM and stored only on this device', search: 'Search services or accounts', noMatch: 'No matching accounts found',
    empty: 'Add your first account', emptyDesc: 'Save a login password, an OTP URI, or both', add: 'Add account', edit: 'Edit account',
    service: 'Service name', account: 'Account', secret: 'OTP URI', type: 'Code type', algorithm: 'Algorithm', digits: 'Digits', period: 'Period (seconds)', counter: 'Current counter', notes: 'Notes',
    matchRules: 'Domain or IP matching rules', matchRulesPlaceholder: 'For example, gmail google, 192.168.1.10', matchRulesHelp: 'Separate rules with commas; all keywords within one rule must match',
    accountType: 'Account type', accountPassword: 'Login password', passwordOnly: 'Password only', optional: 'Optional', showPassword: 'Show password', hidePassword: 'Hide password', copyPassword: 'Copy password', copyPasswordShort: 'Password', passwordCopied: 'Password copied', generatePassword: 'Open password generator',
    passwordLength: 'Length', uppercase: 'Uppercase', lowercase: 'Lowercase', numbers: 'Numbers', special: 'Special characters', avoidAmbiguous: 'Avoid ambiguous characters', generate: 'Generate',
    primaryNavigation: 'Primary navigation', vault: 'Vault', generator: 'Generator', generatorUsername: 'Username', generatorPassword: 'Password', generateUsername: 'Generate username',
    usernameCopied: 'Username copied', generatorInvalid: 'Invalid generator settings', regenerate: 'Regenerate', useGenerated: 'Use', passwordType: 'Password type', randomPassword: 'Random password', passphrase: 'Passphrase',
    minNumbers: 'Minimum numbers', minSpecial: 'Minimum special', wordCount: 'Word count', separator: 'Separator', capitalize: 'Capitalize', includeNumber: 'Include number', copyUsernameShort: 'Username',
    customFields: 'Custom fields', customFieldsHelp: 'Store recovery codes, security answers, and other details', addField: 'Add field', fieldName: 'Field name', fieldValue: 'Field value', removeField: 'Remove field',
    save: 'Save', cancel: 'Cancel', copy: 'Copy', copied: 'Code copied', settings: 'Settings', trash: 'Trash', lock: 'Lock', back: 'Back',
    about: 'About O2FA', aboutEntry: 'About O2FA · v{version}', version: 'Version {version}', aboutDesc: 'A secure, focused, local-first two-factor authenticator.',
    starPrompt: 'If O2FA is useful to you, consider giving it a Star on GitHub.', openGitHub: 'Open GitHub',
    delete: 'Delete', deleteTitle: 'Delete this account?', deleteDesc: 'It will move to trash and be permanently deleted after 7 days.', moveTrash: 'Move to trash',
    restore: 'Restore', permanentDelete: 'Delete permanently', trashEmpty: 'Trash is empty', expires: 'Automatically deleted in {days} days',
    security: 'Security', biometric: 'Biometrics', biometricDesc: 'Use device fingerprint or face unlock', biometricUnavailable: 'Biometrics are unavailable on this device',
    autofill: 'Autofill', autofillDesc: 'Fill usernames and passwords in other apps and browsers', autofillEnabled: 'O2FA is the active system Autofill service', autofillDisabled: 'O2FA Autofill is not enabled', autofillUnsupported: 'Android Autofill is unavailable on this device', enableAutofill: 'Enable Autofill', manageAutofill: 'Manage Autofill', autofillOpenFailed: 'Unable to open system Autofill settings', autofillRequest: 'Autofill request', autofillSource: 'Source: {source}', fillOnly: 'Fill only', associateFill: 'Associate and fill', autofillNoAccount: 'Select an account to continue',
    lockPolicy: 'Lock behavior', lockPolicyDesc: 'Choose when the secure vault needs to be unlocked again.', lockOnRestart: 'Lock on app restart', neverExpire: 'Never expire',
    neverExpireWarning: 'This stores the unlock key on this device. Use it only on a trusted device.', lockPolicyFailed: 'Unable to update lock behavior',
    enableBiometric: 'Enable biometrics', disableBiometric: 'Disable biometrics', verifyPassword: 'Enter your master password to enable biometrics', language: 'Language',
    followSystem: 'System', chinese: '中文', english: 'English', saved: 'Settings saved', invalidPassword: 'Incorrect password or damaged vault',
    passwordShort: 'Master password must be at least 6 characters', passwordMismatch: 'Passwords do not match', required: 'Enter a service, account, and either a login password or valid OTP URI', invalidCounter: 'The HOTP counter must be a non-negative integer',
    accountSaved: 'Account saved', moved: 'Account moved to trash', restored: 'Account restored', deleted: 'Account permanently deleted', bioFailed: 'Biometric authentication failed',
    bioSaveFailed: 'System authentication succeeded, but the biometric credential could not be saved', scanQr: 'Scan QR', selectImage: 'Choose image', qrLoaded: 'QR account loaded',
    qrScanFailed: 'Unable to scan or parse the QR code', cameraPermissionDenied: 'Camera access is required to scan. Allow camera access for O2FA in system settings.', qrImageFailed: 'No supported authenticator QR code was found in the image', importAccounts: 'Import {count} accounts',
    importAccountsDesc: 'These accounts will be added to the current secure vault.', import: 'Import', accountsImported: 'Accounts imported',
    cloudBackup: 'Cloud backup', cloudBackupDesc: 'Verification codes are encrypted with your master password before upload, so the backup service cannot read your accounts.', webdavUrl: 'WebDAV URL',
    backupFolder: 'Backup folder', username: 'Username', webdavPassword: 'WebDAV password', saveBackupSettings: 'Save backup settings', backupNow: 'Back up now', manageBackups: 'Manage backups',
    autoBackup: 'Back up automatically after account changes', autoBackupEnabled: 'Automatic backup after account changes enabled', autoBackupDisabled: 'Automatic backup after account changes disabled', autoBackupComplete: 'Account changes backed up automatically', autoBackupFailed: 'Account saved, but automatic backup failed',
    remoteBackupHint: 'Tap Manage backups to load versions stored in the cloud.', webdavRequired: 'Enter a valid WebDAV URL', backupListLoaded: 'Cloud backups loaded',
    backupComplete: 'Encrypted backup uploaded', backupFailed: 'Unable to access WebDAV backups', restoreBackup: 'Restore this version', deleteBackup: 'Delete backup',
    restoreBackupDesc: 'Enter the master password for this backup. Restoring replaces the current vault.', deleteBackupDesc: 'This permanently deletes the selected version from cloud storage.',
    backupRestored: 'Backup restored', backupDeleted: 'Cloud backup deleted', restoreFailed: 'The backup is invalid, the password is incorrect, or the download failed',
    export: 'Export 2FA data', exportDesc: 'Export a plaintext file or one migration QR containing every authenticator account.', exportFile: 'Export file', universalQr: 'Universal QR',
    plaintextWarningTitle: 'Export plaintext account data?', plaintextWarning: 'The file contains every verification secret, login password, and custom field. Anyone with this file can read this information. Store it securely.',
    exportAnyway: 'Export anyway', exportSaved: 'Saved to Downloads: {file}', exportFailed: 'Export failed', nothingToExport: 'There are no accounts to export', universalQrDesc: 'Scan with a client that supports the Google Authenticator migration format.', done: 'Done',
    checkUpdates: 'Check for updates', currentVersion: 'Current version {version}', latestVersion: 'Latest version {version}', checkNow: 'Check now', checkingUpdates: 'Checking...', alreadyLatest: 'You are using the latest version {version}', updateCheckFailed: 'Unable to check for updates', updateAvailable: 'Update available', updateAvailableDesc: 'Open GitHub Releases to review the changes and download the installer.', viewRelease: 'View release',
  },
} as const;

export type MessageKey = keyof typeof baseMessages['zh-CN'];

const messages: Record<Locale, Record<MessageKey, string>> = {
  ...baseMessages,
  ja: { ...baseMessages.en, ...ja },
  ko: { ...baseMessages.en, ...ko },
  ru: { ...baseMessages.en, ...ru },
  es: { ...baseMessages.en, ...es },
  fr: { ...baseMessages.en, ...fr },
  de: { ...baseMessages.en, ...de },
  'pt-BR': { ...baseMessages.en, ...ptBR },
};

export function resolveLocale(value: LanguagePreference): Locale {
  if (value !== 'auto') return value;
  return localeFromLanguageTag(navigator.language);
}

export function translate(locale: Locale, key: MessageKey, params?: Record<string, string | number>): string {
  let text: string = messages[locale][key];
  for (const [name, value] of Object.entries(params ?? {})) text = text.replace(`{${name}}`, String(value));
  return text;
}
