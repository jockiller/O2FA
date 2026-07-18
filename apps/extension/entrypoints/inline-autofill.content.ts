import { browser } from 'wxt/browser';
import type { InlineAccountSummary, InlineAutofillResponse, InlineCredentialPrompt, InlineFieldKind } from '../lib/inline-autofill';
import { fillOtpInPage, inspectAccountPage } from '../lib/autofill';
import { localeFromLanguageTag, type Locale } from '../lib/locales';
import { loadSettings } from '../lib/settings';
import {
  DEFAULT_PASSPHRASE_OPTIONS,
  DEFAULT_PASSWORD_OPTIONS,
  DEFAULT_USERNAME_OPTIONS,
  generatePassphrase,
  generatePassword,
  generateUsername,
} from '../lib/password-generator';

interface InlineCopy {
  title: string;
  loading: string;
  locked: string;
  noMatches: string;
  usernameOnly: string;
  fill: string;
  saveTitle: string;
  updateTitle: string;
  username: string;
  password: string;
  save: string;
  update: string;
  notNow: string;
  saved: string;
  saveFailed: string;
}

interface GeneratorCopy {
  title: string;
  username: string;
  password: string;
  regenerate: string;
  copy: string;
  copied: string;
  fill: string;
  passwordType: string;
  randomPassword: string;
  passphrase: string;
  length: string;
  words: string;
  uppercase: string;
  lowercase: string;
  numbers: string;
  special: string;
  avoidAmbiguous: string;
  capitalize: string;
  includeNumber: string;
  minNumbers: string;
  minSpecial: string;
  separator: string;
}

const GENERATOR_COPY: Record<Locale, Partial<GeneratorCopy>> = {
  'zh-CN': { title: '用户名与密码生成器', username: '用户名', password: '密码', regenerate: '重新生成', copy: '复制', copied: '已复制', fill: '填充到表单', passwordType: '密码类型', randomPassword: '随机密码', passphrase: '密码短语', length: '长度', words: '单词数', uppercase: '大写', lowercase: '小写', numbers: '数字', special: '特殊字符', avoidAmbiguous: '排除易混淆字符', capitalize: '首字母大写', includeNumber: '包含数字', minNumbers: '最少数字', minSpecial: '最少特殊字符', separator: '分隔符' },
  en: { title: 'Credential generator', username: 'Username', password: 'Password', regenerate: 'Regenerate', copy: 'Copy', copied: 'Copied', fill: 'Fill form', passwordType: 'Password type', randomPassword: 'Random password', passphrase: 'Passphrase', length: 'Length', words: 'Words', uppercase: 'Uppercase', lowercase: 'Lowercase', numbers: 'Numbers', special: 'Special', avoidAmbiguous: 'Avoid ambiguous', capitalize: 'Capitalize', includeNumber: 'Include number', minNumbers: 'Minimum numbers', minSpecial: 'Minimum special', separator: 'Separator' },
  ja: { title: '認証情報の生成', username: 'ユーザー名', password: 'パスワード（12文字）', regenerate: '再生成', copy: 'コピー', copied: 'コピーしました', fill: 'フォームに入力' },
  ko: { title: '로그인 정보 생성기', username: '사용자 이름', password: '비밀번호(12자)', regenerate: '다시 생성', copy: '복사', copied: '복사됨', fill: '양식 채우기' },
  ru: { title: 'Генератор данных', username: 'Имя пользователя', password: 'Пароль (12 символов)', regenerate: 'Создать заново', copy: 'Копировать', copied: 'Скопировано', fill: 'Заполнить форму' },
  es: { title: 'Generador de credenciales', username: 'Usuario', password: 'Contraseña (12 caracteres)', regenerate: 'Regenerar', copy: 'Copiar', copied: 'Copiado', fill: 'Rellenar formulario' },
  fr: { title: 'Générateur d’identifiants', username: 'Identifiant', password: 'Mot de passe (12 caractères)', regenerate: 'Régénérer', copy: 'Copier', copied: 'Copié', fill: 'Remplir le formulaire' },
  de: { title: 'Zugangsdaten erstellen', username: 'Benutzername', password: 'Passwort (12 Zeichen)', regenerate: 'Neu erzeugen', copy: 'Kopieren', copied: 'Kopiert', fill: 'Formular ausfüllen' },
  'pt-BR': { title: 'Gerador de credenciais', username: 'Usuário', password: 'Senha (12 caracteres)', regenerate: 'Gerar novamente', copy: 'Copiar', copied: 'Copiado', fill: 'Preencher formulário' },
};

const COPY: Record<Locale, InlineCopy> = {
  'zh-CN': { title: '选择 O2FA 账户', loading: '正在查找账户...', locked: 'O2FA 已锁定，请先从插件解锁', noMatches: '当前字段没有匹配的账户', usernameOnly: '仅填充用户名', fill: '填充', saveTitle: '保存密码到 O2FA？', updateTitle: '更新 O2FA 中的密码？', username: '用户名', password: '密码', save: '保存', update: '更新', notNow: '暂不', saved: '已保存到 O2FA', saveFailed: '保存失败，请确认 O2FA 已解锁' },
  en: { title: 'Choose an O2FA account', loading: 'Finding accounts...', locked: 'O2FA is locked. Unlock it from the extension first.', noMatches: 'No accounts match this field', usernameOnly: 'Username only', fill: 'Fill', saveTitle: 'Save password to O2FA?', updateTitle: 'Update password in O2FA?', username: 'Username', password: 'Password', save: 'Save', update: 'Update', notNow: 'Not now', saved: 'Saved to O2FA', saveFailed: 'Could not save. Make sure O2FA is unlocked.' },
  ja: { title: 'O2FA アカウントを選択', loading: 'アカウントを検索中...', locked: 'O2FA はロックされています。拡張機能からロックを解除してください。', noMatches: 'このフィールドに一致するアカウントはありません', usernameOnly: 'ユーザー名のみ', fill: '入力', saveTitle: 'パスワードを O2FA に保存しますか？', updateTitle: 'O2FA のパスワードを更新しますか？', username: 'ユーザー名', password: 'パスワード', save: '保存', update: '更新', notNow: '今はしない', saved: 'O2FA に保存しました', saveFailed: '保存できません。O2FA のロックを解除してください。' },
  ko: { title: 'O2FA 계정 선택', loading: '계정을 찾는 중...', locked: 'O2FA가 잠겨 있습니다. 확장 프로그램에서 먼저 잠금을 해제하세요.', noMatches: '이 필드와 일치하는 계정이 없습니다.', usernameOnly: '사용자 이름만', fill: '입력', saveTitle: 'O2FA에 비밀번호를 저장할까요?', updateTitle: 'O2FA의 비밀번호를 업데이트할까요?', username: '사용자 이름', password: '비밀번호', save: '저장', update: '업데이트', notNow: '나중에', saved: 'O2FA에 저장됨', saveFailed: '저장할 수 없습니다. O2FA 잠금을 해제하세요.' },
  ru: { title: 'Выберите учетную запись O2FA', loading: 'Поиск учетных записей...', locked: 'O2FA заблокирован. Сначала разблокируйте расширение.', noMatches: 'Для этого поля нет подходящих учетных записей', usernameOnly: 'Только имя пользователя', fill: 'Заполнить', saveTitle: 'Сохранить пароль в O2FA?', updateTitle: 'Обновить пароль в O2FA?', username: 'Имя пользователя', password: 'Пароль', save: 'Сохранить', update: 'Обновить', notNow: 'Не сейчас', saved: 'Сохранено в O2FA', saveFailed: 'Не удалось сохранить. Разблокируйте O2FA.' },
  es: { title: 'Elegir una cuenta de O2FA', loading: 'Buscando cuentas...', locked: 'O2FA está bloqueado. Desbloquéalo primero desde la extensión.', noMatches: 'No hay cuentas que coincidan con este campo', usernameOnly: 'Solo usuario', fill: 'Rellenar', saveTitle: '¿Guardar contraseña en O2FA?', updateTitle: '¿Actualizar contraseña en O2FA?', username: 'Usuario', password: 'Contraseña', save: 'Guardar', update: 'Actualizar', notNow: 'Ahora no', saved: 'Guardado en O2FA', saveFailed: 'No se pudo guardar. Desbloquea O2FA.' },
  fr: { title: 'Choisir un compte O2FA', loading: 'Recherche des comptes...', locked: 'O2FA est verrouillé. Déverrouillez-le d’abord depuis l’extension.', noMatches: 'Aucun compte ne correspond à ce champ', usernameOnly: 'Identifiant uniquement', fill: 'Remplir', saveTitle: 'Enregistrer le mot de passe dans O2FA ?', updateTitle: 'Mettre à jour le mot de passe dans O2FA ?', username: 'Identifiant', password: 'Mot de passe', save: 'Enregistrer', update: 'Mettre à jour', notNow: 'Pas maintenant', saved: 'Enregistré dans O2FA', saveFailed: 'Échec de l’enregistrement. Déverrouillez O2FA.' },
  de: { title: 'O2FA-Konto auswählen', loading: 'Konten werden gesucht...', locked: 'O2FA ist gesperrt. Entsperren Sie zuerst die Erweiterung.', noMatches: 'Keine passenden Konten für dieses Feld', usernameOnly: 'Nur Benutzername', fill: 'Ausfüllen', saveTitle: 'Passwort in O2FA speichern?', updateTitle: 'Passwort in O2FA aktualisieren?', username: 'Benutzername', password: 'Passwort', save: 'Speichern', update: 'Aktualisieren', notNow: 'Nicht jetzt', saved: 'In O2FA gespeichert', saveFailed: 'Speichern fehlgeschlagen. Entsperren Sie O2FA.' },
  'pt-BR': { title: 'Escolher uma conta O2FA', loading: 'Procurando contas...', locked: 'O2FA está bloqueado. Desbloqueie primeiro pela extensão.', noMatches: 'Nenhuma conta corresponde a este campo', usernameOnly: 'Somente usuário', fill: 'Preencher', saveTitle: 'Salvar senha no O2FA?', updateTitle: 'Atualizar senha no O2FA?', username: 'Usuário', password: 'Senha', save: 'Salvar', update: 'Atualizar', notNow: 'Agora não', saved: 'Salvo no O2FA', saveFailed: 'Não foi possível salvar. Desbloqueie o O2FA.' },
};

const STYLE = `
  :host { all: initial; color-scheme: light; }
  * { box-sizing: border-box; letter-spacing: 0; }
  .layer { position: fixed; inset: 0; z-index: 2147483646; pointer-events: none; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  .field-button { position: fixed; width: 22px; height: 22px; display: grid; place-items: center; padding: 0; border: 1px solid #b9c9bf; border-radius: 5px; color: #fff; background: #246944; box-shadow: 0 1px 3px rgba(24,59,42,.18); cursor: pointer; pointer-events: auto; }
  .field-button:hover, .field-button:focus-visible { background: #1d5939; border-color: #1d5939; outline: 2px solid rgba(36,105,68,.22); outline-offset: 1px; }
  .field-button span { font-size: 8px; line-height: 1; font-weight: 800; }
  .picker { position: fixed; width: min(320px, calc(100vw - 20px)); max-height: min(360px, calc(100vh - 20px)); overflow: hidden; display: grid; grid-template-rows: auto minmax(0, 1fr); border: 1px solid #cdd7d0; border-radius: 7px; color: #28342c; background: #fff; box-shadow: 0 12px 32px rgba(26,45,34,.22); pointer-events: auto; }
  .picker-header { min-height: 46px; display: flex; align-items: center; gap: 10px; padding: 9px 11px; border-bottom: 1px solid #e4e9e5; background: #f7faf8; cursor: move; user-select: none; touch-action: none; }
  .brand { flex: 0 0 27px; width: 27px; height: 27px; display: grid; place-items: center; border-radius: 6px; color: #fff; background: #246944; font-size: 10px; font-weight: 850; }
  .picker-header strong { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; }
  .close { width: 27px; height: 27px; margin-left: auto; display: grid; place-items: center; padding: 0; border: 0; border-radius: 5px; color: #68756d; background: transparent; font-size: 18px; cursor: pointer; }
  .close:hover { background: #e9efeb; }
  .picker-body { min-height: 54px; overflow-y: auto; padding: 7px; }
  .state { min-height: 64px; display: grid; place-items: center; padding: 14px; color: #6b776f; text-align: center; font-size: 12px; line-height: 1.45; }
  .generator { display: grid; gap: 7px; padding: 3px; }
  .generator-row { display: grid; gap: 3px; }
  .generator-label { color: #68756d; font-size: 9px; font-weight: 750; }
  .generator-value-row { min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 4px; }
  .generator-value { min-width: 0; height: 30px; overflow: hidden; display: flex; align-items: center; padding: 0 7px; border: 1px solid #d3dbd5; border-radius: 5px; color: #2f3b33; background: #f8faf8; font: 10px ui-monospace, SFMono-Regular, Menlo, monospace; text-overflow: ellipsis; white-space: nowrap; }
  .generator-button { height: 30px; padding: 0 7px; border: 1px solid #d3dbd5; border-radius: 5px; color: #4f5e55; background: #fff; font-size: 9px; font-weight: 700; cursor: pointer; }
  .generator-button:hover { border-color: #9eafa4; background: #eef3ef; }
  .generator-regenerate { width: 30px; padding: 0; font-size: 16px; line-height: 1; }
  .generator-status { min-height: 10px; color: #287049; text-align: center; font-size: 8px; }
  .generator-settings { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px 6px; padding-top: 5px; border-top: 1px solid #e4e9e5; }
  .generator-setting { min-width: 0; display: grid; gap: 2px; color: #68756d; font-size: 8px; font-weight: 700; line-height: 1.2; }
  .generator-setting.full { grid-column: 1 / -1; }
  .generator-setting input, .generator-setting select { min-width: 0; width: 100%; height: 27px; padding: 0 5px; border: 1px solid #d3dbd5; border-radius: 5px; color: #334039; background: #fff; font-size: 9px; }
  .generator-check { min-height: 22px; display: flex; align-items: center; gap: 4px; color: #59675e; font-size: 8px; font-weight: 650; line-height: 1.2; }
  .generator-check input { width: 12px; height: 12px; margin: 0; accent-color: #246944; }
  .generator-fill { min-height: 30px; border: 1px solid #246944; border-radius: 5px; color: #fff; background: #246944; font-size: 10px; font-weight: 750; cursor: pointer; }
  .generator-fill:hover { background: #1d5939; }
  .account { width: 100%; min-height: 54px; display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; align-items: center; gap: 9px; padding: 7px 8px; border: 0; border-radius: 5px; color: inherit; text-align: left; background: transparent; cursor: pointer; }
  .account:hover, .account:focus-visible { background: #edf4f0; outline: none; }
  .avatar { width: 34px; height: 34px; display: grid; place-items: center; border-radius: 6px; color: #24523a; background: #dfece5; font-size: 13px; font-weight: 800; }
  .account-copy { min-width: 0; display: grid; gap: 3px; }
  .account-copy strong, .account-copy small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .account-copy strong { font-size: 12px; }
  .account-copy small { color: #748078; font-size: 10px; }
  .account-action { color: #246944; font-size: 10px; font-weight: 750; }
  .save-prompt { position: fixed; top: 16px; right: 16px; width: min(330px, calc(100vw - 20px)); overflow: hidden; border: 1px solid #cdd7d0; border-radius: 7px; color: #28342c; background: #fff; box-shadow: 0 12px 32px rgba(26,45,34,.22); pointer-events: auto; }
  .save-header { min-height: 52px; display: grid; grid-template-columns: 30px minmax(0, 1fr) 28px; align-items: center; gap: 9px; padding: 9px 10px; border-bottom: 1px solid #e4e9e5; background: #f7faf8; cursor: move; user-select: none; touch-action: none; }
  .save-header-copy { min-width: 0; display: grid; gap: 3px; }
  .save-header-copy strong, .save-header-copy small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .save-header-copy strong { font-size: 12px; }
  .save-header-copy small { color: #748078; font-size: 10px; }
  .save-body { display: grid; gap: 10px; padding: 12px; }
  .save-field { display: grid; gap: 5px; color: #556159; font-size: 10px; font-weight: 700; }
  .save-field input { width: 100%; min-width: 0; height: 36px; padding: 0 9px; border: 1px solid #cdd5cf; border-radius: 5px; color: #28342c; background: #fff; font: 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; outline: none; }
  .save-field input:focus { border-color: #317652; box-shadow: 0 0 0 3px rgba(49,118,82,.12); }
  .save-secret { height: 36px; display: flex; align-items: center; padding: 0 9px; border: 1px solid #d9dfda; border-radius: 5px; color: #59655d; background: #f7f9f7; font-size: 13px; letter-spacing: 2px; }
  .save-status { min-height: 0; color: #287049; font-size: 10px; line-height: 1.4; }
  .save-status.error { color: #a33c35; }
  .save-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .save-actions button { min-height: 34px; border-radius: 5px; font-size: 11px; font-weight: 750; cursor: pointer; }
  .save-actions .secondary { border: 1px solid #d3dbd5; color: #526057; background: #fff; }
  .save-actions .primary { border: 1px solid #246944; color: #fff; background: #246944; }
  .save-actions button:disabled { opacity: .5; cursor: not-allowed; }
`;

export default defineContentScript({
  matches: ['http://*/*', 'https://*/*'],
  runAt: 'document_idle',
  main() {
    const host = document.createElement('div');
    host.dataset.o2faInline = 'true';
    const shadow = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = STYLE;
    const layer = document.createElement('div');
    layer.className = 'layer';
    shadow.append(style, layer);
    document.documentElement.append(host);

    let fieldButton: HTMLButtonElement | undefined;
    let markedInput: HTMLInputElement | undefined;
    let activeInput: HTMLInputElement | undefined;
    let picker: HTMLDivElement | undefined;
    let savePrompt: HTMLDivElement | undefined;
    let savePromptTimer: number | undefined;
    let pickerManuallyPositioned = false;
    let scanQueued = false;
    let positionQueued = false;
    let copy = COPY.en;
    let generatorCopy = GENERATOR_COPY.en as GeneratorCopy;
    const inlinePasswordOptions = { ...DEFAULT_PASSWORD_OPTIONS, length: 12 };
    const inlinePassphraseOptions = { ...DEFAULT_PASSPHRASE_OPTIONS };
    const inlineUsernameOptions = { ...DEFAULT_USERNAME_OPTIONS };
    let inlinePasswordType: 'password' | 'passphrase' = 'password';
    let lastCapture = { signature: '', at: 0 };

    void loadSettings().then((settings) => {
      const locale = settings.language === 'auto'
        ? localeFromLanguageTag(browser.i18n.getUILanguage())
        : settings.language;
      copy = COPY[locale];
      generatorCopy = { ...GENERATOR_COPY.en, ...GENERATOR_COPY[locale] } as GeneratorCopy;
    }).catch(() => undefined);

    const inputHint = (input: HTMLInputElement) => (
      `${input.name} ${input.id} ${input.placeholder} ${input.autocomplete} ${input.getAttribute('aria-label') ?? ''}`.toLowerCase()
    );

    const visible = (input: HTMLInputElement, minimumWidth = 80) => {
      const style = window.getComputedStyle(input);
      const rect = input.getBoundingClientRect();
      return style.visibility !== 'hidden' && style.display !== 'none' && rect.width >= minimumWidth && rect.height >= 24;
    };

    const fieldKind = (input: HTMLInputElement): InlineFieldKind => {
      const hint = inputHint(input);
      if (input.autocomplete === 'cc-csc' || /cvv|cvc|card.?security/.test(hint)) return 'login';
      return input.autocomplete === 'one-time-code' || /otp|totp|2fa|verification.?code|security.?code|验证码|动态码|安全码/.test(hint)
        ? 'otp'
        : 'login';
    };

    const isEligible = (input: HTMLInputElement) => {
      const kind = fieldKind(input);
      if (input.disabled || input.readOnly || input.dataset.o2faIgnore === 'true' || !visible(input, kind === 'otp' ? 24 : 80)) return false;
      const hint = inputHint(input);
      if (kind === 'otp') return true;
      if (input.type === 'password' || input.autocomplete === 'current-password' || input.autocomplete === 'new-password') return true;
      if (input.autocomplete === 'username' || input.autocomplete === 'email' || input.type === 'email') return true;
      if (!/user|email|login|account|账号|邮箱/.test(hint)) return false;
      const scope: ParentNode = input.form ?? input.parentElement ?? document;
      return Boolean(scope.querySelector('input[type="password"], input[autocomplete="current-password"], input[autocomplete="new-password"]'));
    };

    const markerPriority = (input: HTMLInputElement) => {
      if (input.autocomplete === 'username') return 120;
      if (input.autocomplete === 'email') return 110;
      if (input.type === 'email') return 100;
      if (/user|email|login|account|账号|邮箱/.test(inputHint(input))) return 90;
      if (fieldKind(input) === 'otp') return 85;
      if (input.autocomplete === 'current-password') return 80;
      if (input.type === 'password' && input.autocomplete !== 'new-password') return 70;
      if (input.type === 'password') return 60;
      return 50;
    };

    const closePicker = () => {
      picker?.remove();
      picker = undefined;
      activeInput = undefined;
    };

    const nativeSetValue = (input: HTMLInputElement, value: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, value);
      input.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: value }));
      input.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    };

    const copyText = async (value: string) => {
      try {
        await navigator.clipboard.writeText(value);
        return;
      } catch {
        const textarea = document.createElement('textarea');
        textarea.value = value;
        textarea.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
        document.documentElement.append(textarea);
        textarea.select();
        const copied = document.execCommand('copy');
        textarea.remove();
        if (!copied) throw new Error('copy-failed');
      }
    };

    const findRelatedInputs = (anchor: HTMLInputElement) => {
      const scope: ParentNode = anchor.form ?? anchor.closest('[role="form"]') ?? anchor.parentElement ?? document;
      const inputs = Array.from(scope.querySelectorAll<HTMLInputElement>('input')).filter((input) => !input.disabled && !input.readOnly);
      const password = anchor.type === 'password'
        ? anchor
        : inputs.find((input) => input.type === 'password' || input.autocomplete === 'current-password');
      const username = anchor.type !== 'password' && anchor.autocomplete !== 'new-password'
        ? anchor
        : inputs.find((input) => input.autocomplete === 'username' || input.autocomplete === 'email' || input.type === 'email' || /user|email|login|account|账号|邮箱/.test(inputHint(input)));
      return { username, password };
    };

    const fillCredential = async (account: InlineAccountSummary) => {
      if (!activeInput) return;
      const anchor = activeInput;
      const kind = fieldKind(anchor);
      let response: InlineAutofillResponse;
      try {
        response = await browser.runtime.sendMessage({
          type: 'autofill:inline:credential',
          accountId: account.id,
          fieldKind: kind,
        }) as InlineAutofillResponse;
      } catch {
        renderState(copy.noMatches);
        return;
      }
      if (activeInput !== anchor || !response.ok) return;
      if (response.status === 'otp') {
        const result = fillOtpInPage(response.code);
        if (!result.ok) {
          nativeSetValue(anchor, response.code);
          anchor.focus();
        }
        closePicker();
        return;
      }
      if (response.status !== 'credential') return;
      const fields = findRelatedInputs(anchor);
      if (fields.username) nativeSetValue(fields.username, response.username);
      if (fields.password && response.password) nativeSetValue(fields.password, response.password);
      (fields.password ?? fields.username)?.focus();
      closePicker();
    };

    const renderState = (text: string) => {
      if (!picker) return;
      const body = picker.querySelector<HTMLDivElement>('.picker-body');
      if (!body) return;
      body.replaceChildren();
      const state = document.createElement('div');
      state.className = 'state';
      state.textContent = text;
      body.append(state);
    };

    const renderAccounts = (accounts: InlineAccountSummary[]) => {
      if (!picker) return;
      const body = picker.querySelector<HTMLDivElement>('.picker-body');
      if (!body) return;
      body.replaceChildren();
      if (!accounts.length) return renderGenerator();
      accounts.forEach((account) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'account';
        const avatar = document.createElement('span');
        avatar.className = 'avatar';
        avatar.textContent = account.issuer.slice(0, 1).toUpperCase();
        const details = document.createElement('span');
        details.className = 'account-copy';
        const issuer = document.createElement('strong');
        issuer.textContent = account.issuer;
        const username = document.createElement('small');
        username.textContent = account.username;
        details.append(issuer, username);
        const action = document.createElement('span');
        action.className = 'account-action';
        action.textContent = activeInput && fieldKind(activeInput) === 'otp'
          ? copy.fill
          : account.hasPassword ? copy.fill : copy.usernameOnly;
        button.append(avatar, details, action);
        button.addEventListener('click', () => void fillCredential(account));
        body.append(button);
      });
    };

    const renderGenerator = () => {
      if (!picker || !activeInput) return;
      const body = picker.querySelector<HTMLDivElement>('.picker-body');
      const title = picker.querySelector<HTMLElement>('.picker-header strong');
      if (!body || !title) return;
      title.textContent = generatorCopy.title;
      body.replaceChildren();

      let username = '';
      let password = '';
      username = generateUsername(inlineUsernameOptions);
      try {
        password = inlinePasswordType === 'password'
          ? generatePassword(inlinePasswordOptions)
          : generatePassphrase(inlinePassphraseOptions);
      } catch { /* Invalid password constraints remain editable below. */ }
      const generator = document.createElement('div');
      generator.className = 'generator';
      const status = document.createElement('div');
      status.className = 'generator-status';

      const makeRow = (labelText: string, value: () => string, regenerate: () => void) => {
        const row = document.createElement('div');
        row.className = 'generator-row';
        const label = document.createElement('span');
        label.className = 'generator-label';
        label.textContent = labelText;
        const valueRow = document.createElement('div');
        valueRow.className = 'generator-value-row';
        const output = document.createElement('div');
        output.className = 'generator-value';
        output.textContent = value();
        const regenerateButton = document.createElement('button');
        regenerateButton.type = 'button';
        regenerateButton.className = 'generator-button generator-regenerate';
        regenerateButton.title = generatorCopy.regenerate;
        regenerateButton.setAttribute('aria-label', generatorCopy.regenerate);
        regenerateButton.textContent = '\u21bb';
        regenerateButton.addEventListener('click', () => {
          regenerate();
          output.textContent = value();
          copyButton.disabled = !value();
          status.textContent = '';
        });
        const copyButton = document.createElement('button');
        copyButton.type = 'button';
        copyButton.className = 'generator-button';
        copyButton.textContent = generatorCopy.copy;
        copyButton.disabled = !value();
        copyButton.addEventListener('click', async () => {
          try {
            await copyText(value());
            status.textContent = generatorCopy.copied;
          } catch {
            status.textContent = '';
          }
        });
        valueRow.append(output, regenerateButton, copyButton);
        row.append(label, valueRow);
        return row;
      };

      const usernameRow = makeRow(generatorCopy.username, () => username, () => {
        username = generateUsername(inlineUsernameOptions);
      });
      const passwordRow = makeRow(generatorCopy.password, () => password, () => {
        try {
          password = inlinePasswordType === 'password'
            ? generatePassword(inlinePasswordOptions)
            : generatePassphrase(inlinePassphraseOptions);
        } catch { password = ''; }
      });
      const settings = document.createElement('div');
      settings.className = 'generator-settings';
      const selectSetting = (labelText: string, value: string, options: Array<[string, string]>, onChange: (value: string) => void) => {
        const label = document.createElement('label');
        label.className = 'generator-setting full';
        label.append(document.createTextNode(labelText));
        const select = document.createElement('select');
        options.forEach(([optionValue, text]) => {
          const option = document.createElement('option');
          option.value = optionValue;
          option.textContent = text;
          select.append(option);
        });
        select.value = value;
        select.addEventListener('change', () => { onChange(select.value); renderGenerator(); });
        label.append(select);
        return label;
      };
      const inputSetting = (labelText: string, value: string | number, type: 'text' | 'email' | 'number', onInput: (value: string) => void) => {
        const label = document.createElement('label');
        label.className = 'generator-setting';
        label.append(document.createTextNode(labelText));
        const input = document.createElement('input');
        input.type = type;
        input.value = String(value);
        input.addEventListener('change', () => { onInput(input.value); renderGenerator(); });
        label.append(input);
        return label;
      };
      const checkSetting = (labelText: string, checked: boolean, onChange: (checked: boolean) => void) => {
        const label = document.createElement('label');
        label.className = 'generator-check';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = checked;
        input.addEventListener('change', () => { onChange(input.checked); renderGenerator(); });
        label.append(input, document.createTextNode(labelText));
        return label;
      };
      settings.append(
        checkSetting(generatorCopy.capitalize, inlineUsernameOptions.capitalize, (value) => { inlineUsernameOptions.capitalize = value; }),
        checkSetting(generatorCopy.includeNumber, inlineUsernameOptions.includeNumber, (value) => { inlineUsernameOptions.includeNumber = value; }),
        selectSetting(generatorCopy.passwordType, inlinePasswordType, [['password', generatorCopy.randomPassword], ['passphrase', generatorCopy.passphrase]], (value) => { inlinePasswordType = value as typeof inlinePasswordType; }),
      );
      if (inlinePasswordType === 'password') {
        settings.append(
          inputSetting(generatorCopy.length, inlinePasswordOptions.length, 'number', (value) => { inlinePasswordOptions.length = Number(value); }),
          inputSetting(generatorCopy.minNumbers, inlinePasswordOptions.minNumbers ?? 1, 'number', (value) => { inlinePasswordOptions.minNumbers = Number(value); }),
          inputSetting(generatorCopy.minSpecial, inlinePasswordOptions.minSpecial ?? 1, 'number', (value) => { inlinePasswordOptions.minSpecial = Number(value); }),
          checkSetting(generatorCopy.uppercase, inlinePasswordOptions.uppercase, (value) => { inlinePasswordOptions.uppercase = value; }),
          checkSetting(generatorCopy.lowercase, inlinePasswordOptions.lowercase, (value) => { inlinePasswordOptions.lowercase = value; }),
          checkSetting(generatorCopy.numbers, inlinePasswordOptions.numbers, (value) => { inlinePasswordOptions.numbers = value; }),
          checkSetting(generatorCopy.special, inlinePasswordOptions.special, (value) => { inlinePasswordOptions.special = value; }),
          checkSetting(generatorCopy.avoidAmbiguous, inlinePasswordOptions.avoidAmbiguous, (value) => { inlinePasswordOptions.avoidAmbiguous = value; }),
        );
      } else {
        settings.append(
          inputSetting(generatorCopy.words, inlinePassphraseOptions.words, 'number', (value) => { inlinePassphraseOptions.words = Number(value); }),
          inputSetting(generatorCopy.separator, inlinePassphraseOptions.separator, 'text', (value) => { inlinePassphraseOptions.separator = value; }),
          checkSetting(generatorCopy.capitalize, inlinePassphraseOptions.capitalize, (value) => { inlinePassphraseOptions.capitalize = value; }),
          checkSetting(generatorCopy.includeNumber, inlinePassphraseOptions.includeNumber, (value) => { inlinePassphraseOptions.includeNumber = value; }),
        );
      }
      const fill = document.createElement('button');
      fill.type = 'button';
      fill.className = 'generator-fill';
      fill.textContent = generatorCopy.fill;
      fill.addEventListener('click', () => {
        if (!activeInput) return;
        const fields = findRelatedInputs(activeInput);
        if (fields.username && username) nativeSetValue(fields.username, username);
        if (fields.password && password) nativeSetValue(fields.password, password);
        if (!fields.username && !fields.password) {
          nativeSetValue(activeInput, activeInput.type === 'password' ? password : username);
        }
        (fields.password ?? fields.username ?? activeInput).focus();
        closePicker();
      });
      generator.append(usernameRow, passwordRow, settings, status, fill);
      body.append(generator);
    };

    const positionPicker = () => {
      if (!picker || !activeInput) return;
      if (pickerManuallyPositioned) return;
      const rect = activeInput.getBoundingClientRect();
      const width = Math.min(320, window.innerWidth - 20);
      const left = Math.max(10, Math.min(rect.left, window.innerWidth - width - 10));
      picker.style.left = `${left}px`;
      picker.style.width = `${width}px`;
      const estimatedHeight = Math.min(360, picker.scrollHeight || 180);
      const below = rect.bottom + 6;
      picker.style.top = `${below + estimatedHeight <= window.innerHeight - 10 ? below : Math.max(10, rect.top - estimatedHeight - 6)}px`;
    };

    const openPicker = async (input: HTMLInputElement) => {
      activeInput = input;
      pickerManuallyPositioned = false;
      picker?.remove();
      picker = document.createElement('div');
      picker.className = 'picker';
      const header = document.createElement('div');
      header.className = 'picker-header';
      const brand = document.createElement('span');
      brand.className = 'brand';
      brand.textContent = 'O2';
      const title = document.createElement('strong');
      title.textContent = copy.title;
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'close';
      close.setAttribute('aria-label', 'Close');
      close.textContent = '\u00d7';
      close.addEventListener('click', closePicker);
      let drag: { pointerId: number; offsetX: number; offsetY: number } | undefined;
      header.addEventListener('pointerdown', (event) => {
        if (event.target === close || !picker) return;
        const rect = picker.getBoundingClientRect();
        drag = { pointerId: event.pointerId, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top };
        header.setPointerCapture(event.pointerId);
        event.preventDefault();
      });
      header.addEventListener('pointermove', (event) => {
        if (!drag || drag.pointerId !== event.pointerId || !picker) return;
        const rect = picker.getBoundingClientRect();
        const left = Math.max(8, Math.min(event.clientX - drag.offsetX, window.innerWidth - rect.width - 8));
        const top = Math.max(8, Math.min(event.clientY - drag.offsetY, window.innerHeight - rect.height - 8));
        picker.style.left = `${left}px`;
        picker.style.top = `${top}px`;
        pickerManuallyPositioned = true;
      });
      const stopDragging = (event: PointerEvent) => {
        if (!drag || drag.pointerId !== event.pointerId) return;
        drag = undefined;
        if (header.hasPointerCapture(event.pointerId)) header.releasePointerCapture(event.pointerId);
      };
      header.addEventListener('pointerup', stopDragging);
      header.addEventListener('pointercancel', stopDragging);
      const body = document.createElement('div');
      body.className = 'picker-body';
      header.append(brand, title, close);
      picker.append(header, body);
      layer.append(picker);
      renderState(copy.loading);
      positionPicker();
      try {
        const response = await browser.runtime.sendMessage({
          type: 'autofill:inline:list',
          fieldKind: fieldKind(input),
        }) as InlineAutofillResponse;
        if (!response.ok) return renderGenerator();
        if (response.status === 'locked') return renderState(copy.locked);
        if (response.status === 'ready') renderAccounts(response.accounts);
        requestAnimationFrame(positionPicker);
      } catch {
        renderState(copy.locked);
      }
    };

    const dismissSavePrompt = async (promptId?: string) => {
      window.clearTimeout(savePromptTimer);
      savePromptTimer = undefined;
      savePrompt?.remove();
      savePrompt = undefined;
      if (!promptId) return;
      await browser.runtime.sendMessage({ type: 'autofill:inline:dismiss', promptId }).catch(() => undefined);
    };

    const makeDraggable = (panel: HTMLDivElement, handle: HTMLElement) => {
      let drag: { pointerId: number; offsetX: number; offsetY: number } | undefined;
      handle.addEventListener('pointerdown', (event) => {
        if (event.target instanceof Element && event.target.closest('button')) return;
        const rect = panel.getBoundingClientRect();
        drag = { pointerId: event.pointerId, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top };
        handle.setPointerCapture(event.pointerId);
        event.preventDefault();
      });
      handle.addEventListener('pointermove', (event) => {
        if (!drag || drag.pointerId !== event.pointerId) return;
        const rect = panel.getBoundingClientRect();
        const left = Math.max(8, Math.min(event.clientX - drag.offsetX, window.innerWidth - rect.width - 8));
        const top = Math.max(8, Math.min(event.clientY - drag.offsetY, window.innerHeight - rect.height - 8));
        panel.style.left = `${left}px`;
        panel.style.top = `${top}px`;
        panel.style.right = 'auto';
      });
      const stop = (event: PointerEvent) => {
        if (!drag || drag.pointerId !== event.pointerId) return;
        drag = undefined;
        if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
      };
      handle.addEventListener('pointerup', stop);
      handle.addEventListener('pointercancel', stop);
    };

    const showSavePrompt = (prompt: InlineCredentialPrompt) => {
      if (savePrompt?.dataset.promptId === prompt.id) return;
      closePicker();
      void dismissSavePrompt();
      const panel = document.createElement('div');
      panel.className = 'save-prompt';
      panel.dataset.promptId = prompt.id;
      const header = document.createElement('div');
      header.className = 'save-header';
      const brand = document.createElement('span');
      brand.className = 'brand';
      brand.textContent = 'O2';
      const heading = document.createElement('span');
      heading.className = 'save-header-copy';
      const title = document.createElement('strong');
      title.textContent = prompt.action === 'update' ? copy.updateTitle : copy.saveTitle;
      const service = document.createElement('small');
      service.textContent = prompt.service;
      heading.append(title, service);
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'close';
      close.setAttribute('aria-label', 'Close');
      close.textContent = '\u00d7';
      close.addEventListener('click', () => void dismissSavePrompt(prompt.id));
      header.append(brand, heading, close);

      const body = document.createElement('div');
      body.className = 'save-body';
      const usernameLabel = document.createElement('label');
      usernameLabel.className = 'save-field';
      usernameLabel.append(document.createTextNode(copy.username));
      const username = document.createElement('input');
      username.type = 'text';
      username.autocomplete = 'off';
      username.value = prompt.username;
      usernameLabel.append(username);
      const passwordLabel = document.createElement('label');
      passwordLabel.className = 'save-field';
      passwordLabel.append(document.createTextNode(copy.password));
      const password = document.createElement('div');
      password.className = 'save-secret';
      password.textContent = '\u2022'.repeat(Math.max(8, Math.min(16, prompt.password.length)));
      passwordLabel.append(password);
      const status = document.createElement('div');
      status.className = 'save-status';
      const actions = document.createElement('div');
      actions.className = 'save-actions';
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'secondary';
      cancel.textContent = copy.notNow;
      cancel.addEventListener('click', () => void dismissSavePrompt(prompt.id));
      const confirm = document.createElement('button');
      confirm.type = 'button';
      confirm.className = 'primary';
      confirm.textContent = prompt.action === 'update' ? copy.update : copy.save;
      const updateConfirmState = () => (confirm.disabled = !username.value.trim());
      username.addEventListener('input', updateConfirmState);
      updateConfirmState();
      confirm.addEventListener('click', async () => {
        confirm.disabled = true;
        cancel.disabled = true;
        status.classList.remove('error');
        status.textContent = '';
        try {
          const response = await browser.runtime.sendMessage({
            type: 'autofill:inline:commit',
            promptId: prompt.id,
            username: username.value,
            password: prompt.password,
          }) as InlineAutofillResponse;
          if (!response.ok || response.status !== 'saved') throw new Error('save-failed');
          status.textContent = copy.saved;
          setTimeout(() => void dismissSavePrompt(), 900);
        } catch {
          status.classList.add('error');
          status.textContent = copy.saveFailed;
          cancel.disabled = false;
          updateConfirmState();
        }
      });
      actions.append(cancel, confirm);
      body.append(usernameLabel, passwordLabel, status, actions);
      panel.append(header, body);
      layer.append(panel);
      savePrompt = panel;
      savePromptTimer = window.setTimeout(() => void dismissSavePrompt(prompt.id), 2 * 60 * 1000);
      makeDraggable(panel, header);
    };

    const requestPendingCredential = async () => {
      if (savePrompt) return;
      try {
        const response = await browser.runtime.sendMessage({ type: 'autofill:inline:pending' }) as InlineAutofillResponse;
        if (response.ok && response.status === 'prompt') showSavePrompt(response.prompt);
      } catch {
        // The background may be restarting while the page loads; the next form event can retry.
      }
    };

    const candidateFrom = (scope: ParentNode) => {
      const inputs = Array.from(scope.querySelectorAll<HTMLInputElement>('input')).filter((input) => !input.disabled && !input.readOnly);
      const passwordInputs = inputs.filter((input) => input.type === 'password' && input.value);
      const newPasswords = passwordInputs.filter((input) => input.autocomplete === 'new-password');
      if (newPasswords.length > 1 && new Set(newPasswords.map((input) => input.value)).size > 1) return undefined;
      const passwordInput = passwordInputs.find((input) => input.autocomplete === 'current-password')
        ?? newPasswords[0]
        ?? passwordInputs[0];
      const username = inputs
        .filter((input) => input.type !== 'password' && input.value.trim())
        .map((input) => {
          let score = 0;
          const hint = inputHint(input);
          if (input.autocomplete === 'username') score += 100;
          if (input.autocomplete === 'email') score += 90;
          if (input.type === 'email') score += 70;
          if (/user|email|login|account|账号|邮箱/.test(hint)) score += 40;
          if (input.value.includes('@')) score += 20;
          if (/search|query|otp|code|验证码/.test(hint)) score -= 100;
          return { value: input.value.trim(), score };
        })
        .filter(({ score }) => score > 0)
        .sort((left, right) => right.score - left.score)[0]?.value ?? '';
      return { username, password: passwordInput?.value ?? '', passwordInput };
    };

    const captureSubmittedCredential = async (scope: ParentNode) => {
      const candidate = candidateFrom(scope);
      if (!candidate || (!candidate.username && !candidate.password)) return;
      const signature = `${candidate.username}\u0000${candidate.password.length}`;
      const now = Date.now();
      if (lastCapture.signature === signature && now - lastCapture.at < 1500) return;
      lastCapture = { signature, at: now };
      const service = inspectAccountPage().service;
      try {
        await browser.runtime.sendMessage({
          type: 'autofill:inline:capture',
          service,
          username: candidate.username,
          password: candidate.password,
        });
      } catch {
        return;
      }
      if (!candidate.passwordInput) return;
      const passwordInput = candidate.passwordInput;
      const initialUrl = window.location.href;
      let attempts = 0;
      const timer = window.setInterval(() => {
        attempts += 1;
        const completed = window.location.href !== initialUrl
          || !passwordInput.isConnected
          || !visible(passwordInput)
          || !passwordInput.value;
        if (completed) {
          window.clearInterval(timer);
          void requestPendingCredential();
        } else if (attempts >= 12) {
          window.clearInterval(timer);
        }
      }, 500);
    };

    const positionButton = () => {
      positionQueued = false;
      if (fieldButton && markedInput) {
        const rect = markedInput.getBoundingClientRect();
        const inset = markedInput.type === 'password' ? 31 : 7;
        fieldButton.style.left = `${Math.max(0, rect.right - 22 - inset)}px`;
        fieldButton.style.top = `${Math.max(0, rect.top + (rect.height - 22) / 2)}px`;
      }
      positionPicker();
    };

    const schedulePosition = () => {
      if (positionQueued) return;
      positionQueued = true;
      requestAnimationFrame(positionButton);
    };

    const scan = () => {
      scanQueued = false;
      if (markedInput && (!markedInput.isConnected || !isEligible(markedInput))) {
        fieldButton?.remove();
        fieldButton = undefined;
        markedInput = undefined;
        closePicker();
      }
      if (!markedInput) {
        const input = Array.from(document.querySelectorAll<HTMLInputElement>('input'))
          .filter(isEligible)
          .sort((left, right) => markerPriority(right) - markerPriority(left))[0];
        if (!input) return;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'field-button';
        button.title = 'O2FA';
        button.setAttribute('aria-label', 'O2FA');
        const mark = document.createElement('span');
        mark.textContent = 'O2';
        button.append(mark);
        button.addEventListener('pointerdown', (event) => event.preventDefault());
        button.addEventListener('click', () => {
          if (markedInput) void openPicker(markedInput);
        });
        layer.append(button);
        markedInput = input;
        fieldButton = button;
      }
      schedulePosition();
    };

    const scheduleScan = () => {
      if (scanQueued) return;
      scanQueued = true;
      requestAnimationFrame(scan);
    };

    new MutationObserver(scheduleScan).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['type', 'name', 'autocomplete', 'disabled', 'readonly', 'style', 'class'] });
    window.addEventListener('scroll', schedulePosition, true);
    window.addEventListener('resize', schedulePosition);
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      const promptId = savePrompt?.dataset.promptId;
      if (promptId) void dismissSavePrompt(promptId);
      else closePicker();
    }, true);
    document.addEventListener('submit', (event) => {
      const form = event.target instanceof HTMLFormElement ? event.target : undefined;
      if (form) void captureSubmittedCredential(form);
    }, true);
    document.addEventListener('click', (event) => {
      const target = event.target instanceof Element
        ? event.target.closest<HTMLElement>('button, input[type="submit"], input[type="button"], [role="button"]')
        : null;
      if (!target) return;
      const label = `${target.getAttribute('aria-label') ?? ''} ${'value' in target ? target.value : ''} ${target.textContent ?? ''}`.toLowerCase();
      const submitLike = target instanceof HTMLButtonElement && (target.type === 'submit' || !target.type)
        || target instanceof HTMLInputElement && target.type === 'submit'
        || /sign.?in|log.?in|register|sign.?up|continue|submit|登录|登入|注册|继续/.test(label);
      if (!submitLike) return;
      const controlForm = target instanceof HTMLButtonElement || target instanceof HTMLInputElement ? target.form : null;
      const scope: ParentNode = controlForm ?? target.closest('form') ?? document;
      void captureSubmittedCredential(scope);
    }, true);
    document.addEventListener('pointerdown', (event) => {
      if (event.target !== host && event.target !== markedInput) closePicker();
    }, true);
    browser.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'session' && changes['o2fa.sessionKey']?.newValue === undefined) {
        void dismissSavePrompt();
      }
    });
    scheduleScan();
    window.setTimeout(() => void requestPendingCredential(), 700);
  },
});
