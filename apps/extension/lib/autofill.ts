export interface FillResult {
  ok: boolean;
  reason: 'filled' | 'notFound' | 'ambiguous';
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

  const passwordInput = inputs.find((input) => input.type === 'password' || input.autocomplete === 'current-password');
  if (!passwordInput) return { ok: false, reason: 'notFound' };
  const usernameInput = inputs.find((input) =>
    input !== passwordInput && (
      input.autocomplete === 'username' || input.type === 'email' || /user|email|login|account|账号|邮箱/i.test(
        `${input.name} ${input.id} ${input.placeholder} ${input.getAttribute('aria-label') ?? ''}`,
      )
    ),
  );
  if (username && usernameInput) setValue(usernameInput, username);
  setValue(passwordInput, password);
  passwordInput.focus();
  return { ok: true, reason: 'filled' };
}
