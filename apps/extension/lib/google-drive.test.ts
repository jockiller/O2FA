import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({
  browser: {
    identity: {
      getRedirectURL: vi.fn(),
      launchWebAuthFlow: vi.fn(),
    },
  },
}));
import {
  GOOGLE_DRIVE_BACKUP_NAME,
  GOOGLE_DRIVE_SCOPE,
  GoogleDriveError,
  buildDriveBackupListUrl,
  buildGoogleAuthorizationUrl,
  createCodeChallenge,
  parseGoogleAuthorizationCallback,
  validateGoogleClientId,
} from './google-drive';

describe('Google Drive OAuth', () => {
  it('creates the RFC 7636 S256 code challenge', async () => {
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
    await expect(createCodeChallenge(verifier)).resolves.toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });

  it('builds a code flow URL with PKCE and the appDataFolder scope', () => {
    const url = new URL(buildGoogleAuthorizationUrl({
      clientId: '123-example.apps.googleusercontent.com',
      redirectUri: 'https://extension-id.chromiumapp.org/google',
      state: 'expected-state',
      codeChallenge: 'challenge',
    }));

    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('scope')).toBe(GOOGLE_DRIVE_SCOPE);
    expect(url.searchParams.get('code_challenge')).toBe('challenge');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('state')).toBe('expected-state');
  });

  it('validates the callback redirect and state before returning the code', () => {
    const redirect = 'https://extension-id.chromiumapp.org/google';
    expect(parseGoogleAuthorizationCallback(
      `${redirect}?state=expected&code=authorization-code`,
      redirect,
      'expected',
    )).toBe('authorization-code');

    expect(() => parseGoogleAuthorizationCallback(
      `${redirect}?state=other&code=authorization-code`,
      redirect,
      'expected',
    )).toThrowError(expect.objectContaining({ code: 'oauth_state_mismatch' }));
  });

  it('reports a cancelled authorization with a stable error code', () => {
    expect(() => parseGoogleAuthorizationCallback(
      'https://extension-id.chromiumapp.org/google?state=expected&error=access_denied',
      'https://extension-id.chromiumapp.org/google',
      'expected',
    )).toThrowError(expect.objectContaining({ code: 'oauth_cancelled' }));
  });

  it('rejects values that are not Google OAuth client IDs', () => {
    expect(validateGoogleClientId(' 123-example.apps.googleusercontent.com ')).toBe(
      '123-example.apps.googleusercontent.com',
    );
    expect(() => validateGoogleClientId('https://example.com/client')).toThrow(GoogleDriveError);
  });
});

describe('Google Drive backup location', () => {
  it('queries only the fixed backup in appDataFolder', () => {
    const url = new URL(buildDriveBackupListUrl());
    expect(url.searchParams.get('spaces')).toBe('appDataFolder');
    expect(url.searchParams.get('q')).toContain(`name = '${GOOGLE_DRIVE_BACKUP_NAME}'`);
    expect(url.searchParams.get('q')).toContain("'appDataFolder' in parents");
    expect(url.searchParams.get('pageSize')).toBe('1');
  });
});
