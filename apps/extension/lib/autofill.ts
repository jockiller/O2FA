export interface FillResult {
  ok: boolean;
  reason: 'filled' | 'notFound' | 'ambiguous';
}

export interface AccountPageDetails {
  service: string;
  username: string;
}

// This function is serialized into the active page by chrome.scripting.
export function inspectAccountPage(): AccountPageDetails {
  const hostname = window.location.hostname.toLowerCase().replace(/^www\./, '');
  const genericTitle = /^(sign[ -]?in|log[ -]?in|login|authenticate|authentication|verification|verify|登录|登入|验证)$/i;
  const cleanTitle = (value: string) => value.replace(/\s+/g, ' ').trim();
  const metadataNames = ['application-name', 'apple-mobile-web-app-title'];
  const metadata = metadataNames
    .map((name) => document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content ?? '')
    .concat(document.querySelector<HTMLMetaElement>('meta[property="og:site_name"]')?.content ?? '')
    .map(cleanTitle)
    .find((value) => value && value.length <= 80 && !genericTitle.test(value));
  const ignoredParts = new Set([
    'www', 'accounts', 'account', 'auth', 'login', 'signin', 'sso',
    'com', 'net', 'org', 'edu', 'gov', 'io', 'ai', 'app', 'dev', 'co',
    'cn', 'uk', 'us', 'jp', 'de', 'fr', 'au', 'ca',
  ]);
  const isIpAddress = hostname.includes(':') || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname);
  const domainPart = isIpAddress
    ? hostname
    : hostname.split('.').filter((part) => part && !ignoredParts.has(part)).at(-1) ?? hostname;
  const service = metadata ?? domainPart.replace(/^./, (value) => value.toUpperCase());

  const visible = (element: HTMLElement) => {
    const style = window.getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.visibility !== 'hidden' && style.display !== 'none' && rect.width > 0 && rect.height > 0;
  };
  const candidates = Array.from(document.querySelectorAll<HTMLInputElement>('input'))
    .filter((input) => !input.disabled && !input.readOnly && input.type !== 'password' && input.type !== 'hidden')
    .map((input) => {
      const value = input.value.trim();
      const hint = `${input.name} ${input.id} ${input.placeholder} ${input.getAttribute('aria-label') ?? ''}`;
      let score = 0;
      if (input.autocomplete === 'username') score += 100;
      if (input.autocomplete === 'email') score += 90;
      if (input.type === 'email') score += 70;
      if (/user|email|login|account|账号|邮箱/i.test(hint)) score += 40;
      if (value.includes('@')) score += 30;
      if (visible(input)) score += 10;
      if (/search|query|otp|code|验证码/i.test(hint)) score -= 100;
      return { value, score };
    })
    .filter(({ value, score }) => value && score > 0)
    .sort((a, b) => b.score - a.score);

  return { service, username: candidates[0]?.value ?? '' };
}

// This function is serialized into the active page by chrome.scripting.
export function fillOtpInPage(code: string): FillResult {
  const visible = (element: HTMLElement) => {
    const style = window.getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.visibility !== 'hidden' && style.display !== 'none' && rect.width > 0 && rect.height > 0;
  };

  const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('input')).filter(
    (input) => !input.disabled && !input.readOnly && visible(input),
  );
  const text = (input: HTMLInputElement) =>
    `${input.name} ${input.id} ${input.placeholder} ${input.autocomplete} ${input.getAttribute('aria-label') ?? ''}`.toLowerCase();
  const otpHint = /(otp|totp|2fa|mfa|one.?time|verification|auth|security.?code|验证码|动态码|安全码)/i;

  const setValue = (input: HTMLInputElement, value: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, value);
    input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const segmented = inputs.filter(
    (input) =>
      input.maxLength === 1 &&
      /^(text|tel|number|password)?$/.test(input.type) &&
      (input.inputMode === 'numeric' || input.type === 'tel' || input.type === 'number' || otpHint.test(text(input))),
  );
  if (segmented.length === code.length) {
    segmented.forEach((input, index) => setValue(input, code[index]!));
    segmented[segmented.length - 1]?.focus();
    return { ok: true, reason: 'filled' };
  }

  const candidates = inputs
    .map((input) => {
      let score = 0;
      if (input.autocomplete === 'one-time-code') score += 100;
      if (otpHint.test(text(input))) score += 50;
      if (input.inputMode === 'numeric' || input.type === 'tel' || input.type === 'number') score += 15;
      if (input.maxLength === code.length) score += 20;
      return { input, score };
    })
    .filter(({ score }) => score >= 35)
    .sort((a, b) => b.score - a.score);

  if (!candidates.length) return { ok: false, reason: 'notFound' };
  if (candidates.length > 1 && candidates[0]!.score === candidates[1]!.score) {
    return { ok: false, reason: 'ambiguous' };
  }

  setValue(candidates[0]!.input, code);
  candidates[0]!.input.focus();
  return { ok: true, reason: 'filled' };
}

// This function is serialized into the active page by chrome.scripting.
export function fillLoginInPage(username: string, password: string): FillResult {
  const visible = (element: HTMLElement) => {
    const style = window.getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.visibility !== 'hidden' && style.display !== 'none' && rect.width > 0 && rect.height > 0;
  };
  const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('input')).filter(
    (input) => !input.disabled && !input.readOnly && visible(input),
  );
  const setValue = (input: HTMLInputElement, value: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, value);
    input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const usernameInput = inputs.find((input) =>
    (
      input.autocomplete === 'username' || input.type === 'email' || /user|email|login|account|账号|邮箱/i.test(
        `${input.name} ${input.id} ${input.placeholder} ${input.getAttribute('aria-label') ?? ''}`,
      )
    ),
  );
  const passwordInput = inputs.find((input) => input.type === 'password' || input.autocomplete === 'current-password');
  if (!usernameInput && !passwordInput) return { ok: false, reason: 'notFound' };
  if (username && usernameInput) setValue(usernameInput, username);
  if (password && passwordInput) setValue(passwordInput, password);
  (passwordInput ?? usernameInput)?.focus();
  return { ok: true, reason: 'filled' };
}
