import { browser } from 'wxt/browser';
import { VERSIONED_BACKUP_PREFIX, backupVersionCreatedAt, type RemoteBackupFile } from './backup';

export const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
export const GOOGLE_DRIVE_BACKUP_NAME = 'o2fa-backup-v1.json';

const AUTHORIZATION_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const DRIVE_FILES_ENDPOINT = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_ENDPOINT = 'https://www.googleapis.com/upload/drive/v3/files';
const GOOGLE_DRIVE_LOG_PREFIX = '[O2FA Google Drive]';

function googleDriveLog(event: string, details?: Record<string, unknown>): void {
  if (details) console.info(GOOGLE_DRIVE_LOG_PREFIX, event, details);
  else console.info(GOOGLE_DRIVE_LOG_PREFIX, event);
}

function oauthErrorDetails(error: unknown): Record<string, unknown> {
  return {
    name: error instanceof Error ? error.name : typeof error,
    message: error instanceof Error ? error.message : String(error),
    ...(error && typeof error === 'object' && 'code' in error ? { code: String(error.code) } : {}),
  };
}

export type GoogleDriveErrorCode =
  | 'invalid_client_id'
  | 'oauth_cancelled'
  | 'oauth_denied'
  | 'oauth_api_unsupported'
  | 'oauth_client_mismatch'
  | 'edge_web_client_required'
  | 'oauth_invalid_callback'
  | 'oauth_state_mismatch'
  | 'oauth_scope_missing'
  | 'token_exchange_failed'
  | 'drive_request_failed'
  | 'backup_not_found';

export class GoogleDriveError extends Error {
  constructor(
    public readonly code: GoogleDriveErrorCode,
    message: string,
    public readonly status?: number,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'GoogleDriveError';
  }
}

export interface GoogleDriveToken {
  accessToken: string;
  expiresAt: number;
  scope: string[];
}

export interface GoogleDriveBackupMetadata {
  id: string;
  name: string;
  modifiedTime?: string;
  size?: number;
}

export interface GoogleAuthorizationUrlOptions {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}

export interface GoogleImplicitAuthorizationUrlOptions {
  clientId: string;
  redirectUri: string;
  state: string;
  prompt?: 'none' | 'select_account' | 'consent select_account';
}

interface GoogleTokenResponse {
  access_token?: unknown;
  expires_in?: unknown;
  scope?: unknown;
  token_type?: unknown;
}

interface DriveFileResponse {
  id?: unknown;
  name?: unknown;
  modifiedTime?: unknown;
  size?: unknown;
}

interface DriveFileListResponse {
  files?: unknown;
}

interface ChromeIdentityApi {
  getAuthToken?: (
    details: { interactive: boolean },
    callback: (result?: string | { token?: string }) => void,
  ) => void;
  removeCachedAuthToken?: (details: { token: string }, callback?: () => void) => void;
}

interface ChromeApi {
  identity?: ChromeIdentityApi;
  runtime?: { id?: string; lastError?: { message?: string } };
}

function chromeApi(): ChromeApi | undefined {
  const runtime = globalThis as typeof globalThis & { chrome?: ChromeApi };
  return runtime.chrome;
}

export function classifyChromeIdentityError(message: string, extensionId = ''): GoogleDriveError {
  const detail = message.trim();
  if (/API is not supported|not supported on Microsoft Edge/i.test(detail)) {
    return new GoogleDriveError('oauth_api_unsupported', detail);
  }
  if (/user (did not approve|rejected)|access denied|cancel/i.test(detail)) {
    return new GoogleDriveError('oauth_cancelled', '已取消 Google 授权');
  }
  if (/bad client id|invalid[_ ]client|oauth.*client|client.*(mismatch|not found)/i.test(detail)) {
    return new GoogleDriveError(
      'oauth_client_mismatch',
      extensionId
        ? `Google OAuth 客户端与当前扩展 ID 不匹配：${extensionId}`
        : 'Google OAuth 客户端与当前扩展 ID 不匹配',
    );
  }
  return new GoogleDriveError('oauth_denied', detail ? `Google 授权失败：${detail}` : 'Google 授权失败');
}

function getChromeAuthToken(identity: ChromeIdentityApi, chrome: ChromeApi): Promise<string> {
  return new Promise((resolve, reject) => {
    identity.getAuthToken!({ interactive: true }, (result) => {
      const error = chrome.runtime?.lastError?.message;
      if (error) return reject(classifyChromeIdentityError(error, chrome.runtime?.id));
      const accessToken = typeof result === 'string' ? result : result?.token;
      if (!accessToken) return reject(new GoogleDriveError('oauth_denied', 'Google 未返回访问令牌'));
      resolve(accessToken);
    });
  });
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function randomBase64Url(byteLength: number): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(byteLength)));
}

export function validateGoogleClientId(clientId: string): string {
  const normalized = clientId.trim();
  if (!/^[a-z0-9][a-z0-9._-]*\.apps\.googleusercontent\.com$/i.test(normalized)) {
    throw new GoogleDriveError('invalid_client_id', 'Google OAuth Client ID 格式无效');
  }
  return normalized;
}

export async function createCodeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}

export async function createPkcePair(): Promise<{ verifier: string; challenge: string }> {
  const verifier = randomBase64Url(32);
  return { verifier, challenge: await createCodeChallenge(verifier) };
}

export function buildGoogleAuthorizationUrl(options: GoogleAuthorizationUrlOptions): string {
  const url = new URL(AUTHORIZATION_ENDPOINT);
  url.search = new URLSearchParams({
    client_id: validateGoogleClientId(options.clientId),
    redirect_uri: options.redirectUri,
    response_type: 'code',
    scope: GOOGLE_DRIVE_SCOPE,
    state: options.state,
    code_challenge: options.codeChallenge,
    code_challenge_method: 'S256',
    access_type: 'online',
    include_granted_scopes: 'true',
    prompt: 'select_account',
  }).toString();
  return url.toString();
}

export function buildGoogleImplicitAuthorizationUrl(options: GoogleImplicitAuthorizationUrlOptions): string {
  const url = new URL(AUTHORIZATION_ENDPOINT);
  url.search = new URLSearchParams({
    client_id: validateGoogleClientId(options.clientId),
    redirect_uri: options.redirectUri,
    response_type: 'token',
    scope: GOOGLE_DRIVE_SCOPE,
    state: options.state,
    include_granted_scopes: 'true',
    prompt: options.prompt ?? 'select_account',
  }).toString();
  return url.toString();
}

export function parseGoogleTokenCallback(
  callbackUrl: string,
  expectedRedirectUri: string,
  expectedState: string,
): GoogleDriveToken {
  let callback: URL;
  let redirect: URL;
  try {
    callback = new URL(callbackUrl);
    redirect = new URL(expectedRedirectUri);
  } catch {
    throw new GoogleDriveError('oauth_invalid_callback', 'Google 授权回调地址无效');
  }
  if (callback.origin !== redirect.origin || callback.pathname !== redirect.pathname) {
    throw new GoogleDriveError('oauth_invalid_callback', 'Google 授权回调来源无效');
  }

  const params = new URLSearchParams(callback.hash.replace(/^#/, '') || callback.search.replace(/^\?/, ''));
  if (params.get('state') !== expectedState) {
    throw new GoogleDriveError('oauth_state_mismatch', 'Google 授权状态校验失败');
  }
  const error = params.get('error');
  if (error) {
    throw new GoogleDriveError(
      error === 'access_denied' ? 'oauth_cancelled' : 'oauth_denied',
      params.get('error_description') || `Google 授权失败：${error}`,
    );
  }
  const accessToken = params.get('access_token');
  if (!accessToken) throw new GoogleDriveError('oauth_invalid_callback', 'Google 授权回调缺少访问令牌');
  const expiresIn = Number(params.get('expires_in'));
  const scopeParam = params.get('scope');
  const scope = (scopeParam || GOOGLE_DRIVE_SCOPE).split(/\s+/).filter(Boolean);
  if (scopeParam && !scope.includes(GOOGLE_DRIVE_SCOPE)) {
    throw new GoogleDriveError('oauth_scope_missing', 'Google 授权未包含 Drive 应用数据权限');
  }
  return {
    accessToken,
    expiresAt: Date.now() + (Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 3600) * 1000,
    scope,
  };
}

export function parseGoogleAuthorizationCallback(
  callbackUrl: string,
  expectedRedirectUri: string,
  expectedState: string,
): string {
  let callback: URL;
  let redirect: URL;
  try {
    callback = new URL(callbackUrl);
    redirect = new URL(expectedRedirectUri);
  } catch {
    throw new GoogleDriveError('oauth_invalid_callback', 'Google 授权回调地址无效');
  }

  if (callback.origin !== redirect.origin || callback.pathname !== redirect.pathname) {
    throw new GoogleDriveError('oauth_invalid_callback', 'Google 授权回调来源无效');
  }
  if (callback.searchParams.get('state') !== expectedState) {
    throw new GoogleDriveError('oauth_state_mismatch', 'Google 授权状态校验失败');
  }

  const error = callback.searchParams.get('error');
  if (error) {
    const description = callback.searchParams.get('error_description');
    throw new GoogleDriveError(
      error === 'access_denied' ? 'oauth_cancelled' : 'oauth_denied',
      description || (error === 'access_denied' ? '已取消 Google 授权' : `Google 授权失败：${error}`),
    );
  }

  const code = callback.searchParams.get('code');
  if (!code) throw new GoogleDriveError('oauth_invalid_callback', 'Google 授权回调缺少授权码');
  return code;
}

async function readErrorMessage(response: Response): Promise<string | undefined> {
  try {
    const body = await response.clone().json() as { error?: unknown };
    if (typeof body.error === 'string') return body.error;
    if (body.error && typeof body.error === 'object') {
      const message = (body.error as { message?: unknown }).message;
      if (typeof message === 'string') return message;
    }
  } catch {
    // A non-JSON error response is handled by the status fallback.
  }
  return undefined;
}

async function exchangeAuthorizationCode(
  clientId: string,
  redirectUri: string,
  code: string,
  codeVerifier: string,
): Promise<GoogleDriveToken> {
  let response: Response;
  try {
    response = await fetch(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        code,
        code_verifier: codeVerifier,
        grant_type: 'authorization_code',
      }),
    });
  } catch (error) {
    throw new GoogleDriveError(
      'token_exchange_failed',
      '无法连接 Google OAuth 令牌服务',
      undefined,
      { cause: error },
    );
  }

  if (!response.ok) {
    const detail = await readErrorMessage(response);
    throw new GoogleDriveError(
      'token_exchange_failed',
      detail ? `Google 令牌交换失败：${detail}` : `Google 令牌交换失败（HTTP ${response.status}）`,
      response.status,
    );
  }

  const body = await response.json() as GoogleTokenResponse;
  if (typeof body.access_token !== 'string' || !body.access_token) {
    throw new GoogleDriveError('token_exchange_failed', 'Google 令牌响应缺少访问令牌');
  }
  if (body.token_type !== undefined && (
    typeof body.token_type !== 'string' || body.token_type.toLowerCase() !== 'bearer'
  )) {
    throw new GoogleDriveError('token_exchange_failed', 'Google 返回了不支持的令牌类型');
  }

  const expiresIn = typeof body.expires_in === 'number' && body.expires_in > 0 ? body.expires_in : 3600;
  const scope = typeof body.scope === 'string' ? body.scope.split(/\s+/).filter(Boolean) : [GOOGLE_DRIVE_SCOPE];
  return { accessToken: body.access_token, expiresAt: Date.now() + expiresIn * 1000, scope };
}

/** Run this from the extension background context so closing the popup cannot abort OAuth. */
export async function authorizeGoogleDrive(webClientId: string): Promise<GoogleDriveToken> {
  const normalizedWebClientId = validateGoogleClientId(webClientId);
  const redirectUri = browser.identity.getRedirectURL('google');
  googleDriveLog('OAuth initialization', {
    clientIdSuffix: normalizedWebClientId.slice(-32),
    redirectUri,
    requestedScope: GOOGLE_DRIVE_SCOPE,
  });
  const authorizeWeb = async (interactive: boolean): Promise<GoogleDriveToken> => {
    const state = randomBase64Url(24);
    const prompt = interactive ? 'consent select_account' : 'none';
    const authorizationUrl = buildGoogleImplicitAuthorizationUrl({
      clientId: normalizedWebClientId,
      redirectUri,
      state,
      prompt,
    });
    googleDriveLog('Launching OAuth flow', { interactive, prompt });
    const callbackUrl = await browser.identity.launchWebAuthFlow({ url: authorizationUrl, interactive });
    if (!callbackUrl) throw new GoogleDriveError('oauth_cancelled', 'Google 授权未完成');
    googleDriveLog('OAuth callback received', {
      interactive,
      callbackOrigin: new URL(callbackUrl).origin,
      callbackPath: new URL(callbackUrl).pathname,
    });
    const token = parseGoogleTokenCallback(callbackUrl, redirectUri, state);
    googleDriveLog('OAuth token accepted', {
      scope: token.scope,
      hasDriveAppDataScope: token.scope.includes(GOOGLE_DRIVE_SCOPE),
      expiresInSeconds: Math.max(0, Math.round((token.expiresAt - Date.now()) / 1000)),
    });
    return token;
  };

  try {
    return await authorizeWeb(false);
  } catch (error) {
    googleDriveLog('Silent OAuth unavailable; visible consent required', oauthErrorDetails(error));
    // First use or an expired Google session requires one visible authorization.
  }
  try {
    return await authorizeWeb(true);
  } catch (error) {
    console.error(GOOGLE_DRIVE_LOG_PREFIX, 'Visible OAuth failed', oauthErrorDetails(error));
    if (error instanceof GoogleDriveError) throw error;
    throw new GoogleDriveError('oauth_cancelled', 'Google 授权窗口已关闭或授权被取消', undefined, { cause: error });
  }
}

export async function removeCachedGoogleDriveToken(accessToken: string): Promise<void> {
  const identity = chromeApi()?.identity;
  if (!identity?.removeCachedAuthToken) return;
  await new Promise<void>((resolve) => identity.removeCachedAuthToken!({ token: accessToken }, resolve));
}

function driveHeaders(accessToken: string, extra?: HeadersInit): Headers {
  if (!accessToken.trim()) throw new GoogleDriveError('drive_request_failed', 'Google 访问令牌为空');
  const headers = new Headers(extra);
  headers.set('Authorization', `Bearer ${accessToken}`);
  return headers;
}

async function driveFetch(url: string, init: RequestInit = {}): Promise<Response> {
  let response: Response;
  const requestUrl = new URL(url);
  const method = init.method ?? 'GET';
  googleDriveLog('Drive API request', { method, path: requestUrl.pathname });
  try {
    response = await fetch(url, init);
  } catch (error) {
    console.error(GOOGLE_DRIVE_LOG_PREFIX, 'Drive API network error', {
      method,
      path: requestUrl.pathname,
      ...oauthErrorDetails(error),
    });
    throw new GoogleDriveError('drive_request_failed', '无法连接 Google Drive', undefined, { cause: error });
  }
  googleDriveLog('Drive API response', { method, path: requestUrl.pathname, status: response.status });
  if (!response.ok) {
    const detail = await readErrorMessage(response);
    console.error(GOOGLE_DRIVE_LOG_PREFIX, 'Drive API rejected request', {
      method,
      path: requestUrl.pathname,
      status: response.status,
      detail,
    });
    throw new GoogleDriveError(
      'drive_request_failed',
      detail ? `Google Drive 请求失败：${detail}` : `Google Drive 请求失败（HTTP ${response.status}）`,
      response.status,
    );
  }
  return response;
}

function parseDriveFile(value: unknown): GoogleDriveBackupMetadata {
  if (!value || typeof value !== 'object') {
    throw new GoogleDriveError('drive_request_failed', 'Google Drive 返回了无效的文件信息');
  }
  const file = value as DriveFileResponse;
  if (typeof file.id !== 'string' || typeof file.name !== 'string') {
    throw new GoogleDriveError('drive_request_failed', 'Google Drive 文件信息缺少 ID 或名称');
  }
  return {
    id: file.id,
    name: file.name,
    ...(typeof file.modifiedTime === 'string' ? { modifiedTime: file.modifiedTime } : {}),
    ...(typeof file.size === 'string' && /^\d+$/.test(file.size) ? { size: Number(file.size) } : {}),
  };
}

export function buildDriveBackupListUrl(): string {
  const url = new URL(DRIVE_FILES_ENDPOINT);
  url.search = new URLSearchParams({
    spaces: 'appDataFolder',
    q: `'appDataFolder' in parents and name = '${GOOGLE_DRIVE_BACKUP_NAME}' and trashed = false`,
    orderBy: 'modifiedTime desc',
    pageSize: '1',
    fields: 'files(id,name,modifiedTime,size)',
  }).toString();
  return url.toString();
}

export function buildDriveBackupVersionsListUrl(): string {
  const prefix = `${VERSIONED_BACKUP_PREFIX}-`;
  const url = new URL(DRIVE_FILES_ENDPOINT);
  url.search = new URLSearchParams({
    spaces: 'appDataFolder',
    q: `'appDataFolder' in parents and name contains '${prefix}' and trashed = false`,
    orderBy: 'name desc',
    pageSize: '1000',
    fields: 'files(id,name,modifiedTime,size)',
  }).toString();
  return url.toString();
}

export async function getGoogleDriveBackupMetadata(
  accessToken: string,
): Promise<GoogleDriveBackupMetadata | null> {
  const response = await driveFetch(buildDriveBackupListUrl(), {
    headers: driveHeaders(accessToken),
  });
  const body = await response.json() as DriveFileListResponse;
  if (!Array.isArray(body.files) || body.files.length === 0) {
    googleDriveLog('Drive API verification succeeded; no existing backup found');
    return null;
  }
  googleDriveLog('Drive API verification succeeded; existing backup found');
  return parseDriveFile(body.files[0]);
}

async function createBackupFile(accessToken: string, name = GOOGLE_DRIVE_BACKUP_NAME): Promise<GoogleDriveBackupMetadata> {
  const response = await driveFetch(`${DRIVE_FILES_ENDPOINT}?fields=id,name,modifiedTime,size`, {
    method: 'POST',
    headers: driveHeaders(accessToken, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      name,
      parents: ['appDataFolder'],
      mimeType: 'application/json',
      appProperties: { application: 'o2fa', backupFormat: '1' },
    }),
  });
  return parseDriveFile(await response.json());
}

export async function listGoogleDriveBackupFiles(accessToken: string): Promise<RemoteBackupFile[]> {
  const response = await driveFetch(buildDriveBackupVersionsListUrl(), { headers: driveHeaders(accessToken) });
  const body = await response.json() as DriveFileListResponse;
  if (!Array.isArray(body.files)) return [];
  return body.files.flatMap((value) => {
    const file = parseDriveFile(value);
    const createdAt = backupVersionCreatedAt(file.name);
    return createdAt === undefined ? [] : [{ ...file, createdAt }];
  }).sort((left, right) => right.createdAt - left.createdAt);
}

async function googleDriveBackupFile(accessToken: string, name: string): Promise<GoogleDriveBackupMetadata | null> {
  const files = await listGoogleDriveBackupFiles(accessToken);
  return files.find((file) => file.name === name) ?? null;
}

export async function uploadGoogleDriveBackupFile(
  accessToken: string,
  name: string,
  encryptedBackupJson: string,
): Promise<RemoteBackupFile> {
  if (!encryptedBackupJson.trim()) throw new GoogleDriveError('drive_request_failed', '备份内容为空');
  const file = await createBackupFile(accessToken, name);
  const url = `${DRIVE_UPLOAD_ENDPOINT}/${encodeURIComponent(file.id)}?uploadType=media&fields=id,name,modifiedTime,size`;
  const uploaded = parseDriveFile(await (await driveFetch(url, {
    method: 'PATCH',
    headers: driveHeaders(accessToken, { 'Content-Type': 'application/json' }),
    body: encryptedBackupJson,
  })).json());
  const createdAt = backupVersionCreatedAt(uploaded.name);
  if (createdAt === undefined) throw new GoogleDriveError('drive_request_failed', '备份版本文件名无效');
  return { ...uploaded, createdAt };
}

export async function downloadGoogleDriveBackupFile(accessToken: string, name: string): Promise<string> {
  const file = await googleDriveBackupFile(accessToken, name);
  if (!file) throw new GoogleDriveError('backup_not_found', 'Google Drive 中没有所选 O2FA 备份');
  return (await driveFetch(`${DRIVE_FILES_ENDPOINT}/${encodeURIComponent(file.id)}?alt=media`, {
    headers: driveHeaders(accessToken),
  })).text();
}

export async function deleteGoogleDriveBackupFile(accessToken: string, name: string): Promise<boolean> {
  const file = await googleDriveBackupFile(accessToken, name);
  if (!file) return false;
  await driveFetch(`${DRIVE_FILES_ENDPOINT}/${encodeURIComponent(file.id)}`, {
    method: 'DELETE',
    headers: driveHeaders(accessToken),
  });
  return true;
}

export async function upsertGoogleDriveBackup(
  accessToken: string,
  encryptedBackupJson: string,
): Promise<GoogleDriveBackupMetadata> {
  if (!encryptedBackupJson.trim()) {
    throw new GoogleDriveError('drive_request_failed', '备份内容为空');
  }
  const current = await getGoogleDriveBackupMetadata(accessToken);
  const file = current ?? await createBackupFile(accessToken);
  const url = `${DRIVE_UPLOAD_ENDPOINT}/${encodeURIComponent(file.id)}?uploadType=media&fields=id,name,modifiedTime,size`;
  const response = await driveFetch(url, {
    method: 'PATCH',
    headers: driveHeaders(accessToken, { 'Content-Type': 'application/json' }),
    body: encryptedBackupJson,
  });
  return parseDriveFile(await response.json());
}

export async function downloadGoogleDriveBackup(accessToken: string): Promise<string> {
  const file = await getGoogleDriveBackupMetadata(accessToken);
  if (!file) throw new GoogleDriveError('backup_not_found', 'Google Drive 中没有 O2FA 备份');
  const url = `${DRIVE_FILES_ENDPOINT}/${encodeURIComponent(file.id)}?alt=media`;
  const response = await driveFetch(url, { headers: driveHeaders(accessToken) });
  return response.text();
}

export async function deleteGoogleDriveBackup(accessToken: string): Promise<boolean> {
  const file = await getGoogleDriveBackupMetadata(accessToken);
  if (!file) return false;
  await driveFetch(`${DRIVE_FILES_ENDPOINT}/${encodeURIComponent(file.id)}`, {
    method: 'DELETE',
    headers: driveHeaders(accessToken),
  });
  googleDriveLog('Remote backup file deleted', { fileId: file.id });
  return true;
}
