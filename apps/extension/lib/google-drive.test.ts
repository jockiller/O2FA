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
  buildDriveBackupVersionsListUrl,
  buildGoogleAuthorizationUrl,
  buildGoogleImplicitAuthorizationUrl,
  classifyChromeIdentityError,
  createCodeChallenge,
  deleteGoogleDriveBackup,
  parseGoogleAuthorizationCallback,
  parseGoogleTokenCallback,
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

  it('builds and validates the token flow used by Edge', () => {
    const redirectUri = 'https://extension-id.chromiumapp.org/google';
    const url = new URL(buildGoogleImplicitAuthorizationUrl({
      clientId: '123-web.apps.googleusercontent.com',
      redirectUri,
      state: 'expected-state',
    }));
    expect(url.searchParams.get('response_type')).toBe('token');
    expect(url.searchParams.get('redirect_uri')).toBe(redirectUri);
    expect(url.searchParams.get('prompt')).toBe('select_account');

    const token = parseGoogleTokenCallback(
      `${redirectUri}#access_token=token&expires_in=3600&state=expected-state&scope=${encodeURIComponent(GOOGLE_DRIVE_SCOPE)}`,
      redirectUri,
      'expected-state',
    );
    expect(token.accessToken).toBe('token');
    expect(token.scope).toContain(GOOGLE_DRIVE_SCOPE);
    expect(() => parseGoogleTokenCallback(
      `${redirectUri}#access_token=token&state=expected-state&scope=openid`,
      redirectUri,
      'expected-state',
    )).toThrowError(expect.objectContaining({ code: 'oauth_scope_missing' }));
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

  it('distinguishes an extension ID mismatch from user cancellation', () => {
    expect(classifyChromeIdentityError('OAuth2 request failed: bad client id', 'abcdefghijklmnop')).toMatchObject({
      code: 'oauth_client_mismatch',
      message: expect.stringContaining('abcdefghijklmnop'),
    });
    expect(classifyChromeIdentityError('The user did not approve access')).toMatchObject({
      code: 'oauth_cancelled',
    });
    expect(classifyChromeIdentityError('This API is not supported on Microsoft Edge.')).toMatchObject({
      code: 'oauth_api_unsupported',
    });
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

  it('queries versioned backup files in appDataFolder', () => {
    const url = new URL(buildDriveBackupVersionsListUrl());
    expect(url.searchParams.get('q')).toContain("name contains 'o2fa-backup-'");
    expect(url.searchParams.get('pageSize')).toBe('1000');
  });

  it('deletes the existing appDataFolder backup file', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ files: [{ id: 'file-1', name: GOOGLE_DRIVE_BACKUP_NAME }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(deleteGoogleDriveBackup('access-token')).resolves.toBe(true);
    expect(fetchMock).toHaveBeenLastCalledWith(
      'https://www.googleapis.com/drive/v3/files/file-1',
      expect.objectContaining({ method: 'DELETE' }),
    );
    vi.unstubAllGlobals();
  });
});
