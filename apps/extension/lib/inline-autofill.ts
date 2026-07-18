export interface InlineAccountSummary {
  id: string;
  issuer: string;
  username: string;
  hasPassword: boolean;
  hasOtp: boolean;
}

export type InlineFieldKind = 'login' | 'otp';

export interface InlineCredentialPrompt {
  id: string;
  action: 'save' | 'update';
  service: string;
  username: string;
  password: string;
}

export type InlineAutofillMessage =
  | { type: 'autofill:inline:list'; fieldKind: InlineFieldKind }
  | { type: 'autofill:inline:credential'; accountId: string; fieldKind: InlineFieldKind }
  | { type: 'autofill:inline:capture'; service: string; username: string; password: string }
  | { type: 'autofill:inline:pending' }
  | { type: 'autofill:inline:commit'; promptId: string; username: string; password: string }
  | { type: 'autofill:inline:dismiss'; promptId: string };

export type InlineAutofillResponse =
  | { ok: true; status: 'ready'; accounts: InlineAccountSummary[] }
  | { ok: true; status: 'locked'; accounts: [] }
  | { ok: true; status: 'credential'; username: string; password: string }
  | { ok: true; status: 'otp'; code: string }
  | { ok: true; status: 'captured' | 'staged' | 'none' | 'saved' | 'dismissed' }
  | { ok: true; status: 'prompt'; prompt: InlineCredentialPrompt }
  | { ok: false; error: 'invalid_page' | 'invalid_data' | 'not_found' | 'not_allowed' | 'expired' };
