import { XMLParser } from 'fast-xml-parser';
import {
  backupDirectoryUrl,
  backupTargetUrl,
  backupVersionCreatedAt,
  backupVersionTargetUrl,
  type BackupMetadata,
  type RemoteBackupFile,
  type WebDavBackupConfig,
} from './backup';

export class WebDavBackupError extends Error {
  constructor(message: string, public readonly status?: number, options?: ErrorOptions) {
    super(message, options);
    this.name = 'WebDavBackupError';
  }
}

const LOG_PREFIX = '[O2FA WebDAV]';
type WebDavFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
let webDavFetch: WebDavFetch = (input, init) => fetch(input, init);

export function setWebDavFetch(fetcher: WebDavFetch): void {
  webDavFetch = fetcher;
}

function logTarget(targetUrl: string): string {
  try {
    const url = new URL(targetUrl);
    return `${url.origin}${url.pathname}`;
  } catch {
    return '<invalid-url>';
  }
}

function errorDetails(error: unknown) {
  return error instanceof Error
    ? { name: error.name, message: error.message }
    : { error: String(error) };
}

function base64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

async function request(
  config: WebDavBackupConfig,
  method: 'HEAD' | 'GET' | 'PUT' | 'DELETE' | 'PROPFIND' | 'MKCOL',
  body?: string,
  targetUrl = backupTargetUrl(config),
): Promise<Response> {
  const requestDetails = {
    method,
    target: logTarget(targetUrl),
    hasCredentials: Boolean(config.username || config.password),
    bodyLength: body === undefined ? 0 : new TextEncoder().encode(body).byteLength,
  };
  console.info(LOG_PREFIX, 'Request started', requestDetails);
  const headers = new Headers();
  if (config.username || config.password) headers.set('Authorization', `Basic ${base64Utf8(`${config.username}:${config.password}`)}`);
  if (method === 'PROPFIND') {
    headers.set('Depth', '1');
    headers.set('Content-Type', 'application/xml; charset=utf-8');
  } else if (body !== undefined) headers.set('Content-Type', 'application/json');
  let response: Response;
  try {
    response = await webDavFetch(targetUrl, { method, headers, ...(body === undefined ? {} : { body }) });
  } catch (error) {
    console.error(LOG_PREFIX, 'Network request failed before receiving a response', {
      ...requestDetails,
      ...errorDetails(error),
    });
    throw new WebDavBackupError('Unable to connect to WebDAV', undefined, { cause: error });
  }
  console.info(LOG_PREFIX, 'Response received', {
    ...requestDetails,
    status: response.status,
    statusText: response.statusText,
    contentType: response.headers.get('content-type'),
  });
  if (!response.ok
    && !((method === 'HEAD' || method === 'DELETE') && response.status === 404)
    && !(method === 'MKCOL' && response.status === 405)) {
    console.error(LOG_PREFIX, 'WebDAV server rejected request', {
      ...requestDetails,
      status: response.status,
      statusText: response.statusText,
    });
    throw new WebDavBackupError(`WebDAV request failed (HTTP ${response.status})`, response.status);
  }
  return response;
}

function metadata(response: Response): BackupMetadata {
  const modifiedTime = response.headers.get('last-modified') ?? undefined;
  const contentLength = response.headers.get('content-length');
  return {
    ...(modifiedTime ? { modifiedTime } : {}),
    ...(contentLength && /^\d+$/.test(contentLength) ? { size: Number(contentLength) } : {}),
  };
}

export async function getWebDavBackupMetadata(config: WebDavBackupConfig): Promise<BackupMetadata | null> {
  const response = await request(config, 'HEAD');
  return response.status === 404 ? null : metadata(response);
}

export async function uploadWebDavBackup(config: WebDavBackupConfig, contents: string): Promise<BackupMetadata> {
  await ensureWebDavBackupFolder(config);
  const response = await request(config, 'PUT', contents);
  return metadata(response);
}

export async function ensureWebDavBackupFolder(config: WebDavBackupConfig): Promise<void> {
  if (!config.folder) return;
  let target = `${config.url.replace(/\/$/, '')}/`;
  for (const segment of config.folder.split('/').filter(Boolean)) {
    target += `${encodeURIComponent(segment)}/`;
    await request(config, 'MKCOL', undefined, target);
  }
}

export async function downloadWebDavBackup(config: WebDavBackupConfig): Promise<string> {
  const response = await request(config, 'GET');
  return response.text();
}

export async function deleteWebDavBackup(config: WebDavBackupConfig): Promise<boolean> {
  const response = await request(config, 'DELETE');
  return response.status !== 404;
}

function arrayOf<T>(value: T | T[] | undefined): T[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

export async function listWebDavBackupFiles(config: WebDavBackupConfig): Promise<RemoteBackupFile[]> {
  const response = await request(
    config,
    'PROPFIND',
    '<?xml version="1.0" encoding="utf-8"?><propfind xmlns="DAV:"><prop><getlastmodified/><getcontentlength/><resourcetype/></prop></propfind>',
    backupDirectoryUrl(config),
  );
  const document = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true }).parse(await response.text()) as {
    multistatus?: { response?: Array<{ href?: string; propstat?: { prop?: { getlastmodified?: string; getcontentlength?: number | string } } | Array<{ prop?: { getlastmodified?: string; getcontentlength?: number | string } }> }> };
  };
  const files = arrayOf(document.multistatus?.response).flatMap((entry) => {
    if (typeof entry.href !== 'string') return [];
    let name: string;
    try {
      const pathname = new URL(entry.href, backupDirectoryUrl(config)).pathname.replace(/\/$/, '');
      name = decodeURIComponent(pathname.slice(pathname.lastIndexOf('/') + 1));
    } catch {
      return [];
    }
    const createdAt = backupVersionCreatedAt(name);
    if (createdAt === undefined) return [];
    const properties = arrayOf(entry.propstat)[0]?.prop;
    const size = Number(properties?.getcontentlength);
    return [{
      id: name,
      name,
      createdAt,
      ...(typeof properties?.getlastmodified === 'string' ? { modifiedTime: properties.getlastmodified } : {}),
      ...(Number.isFinite(size) ? { size } : {}),
    }];
  }).sort((left, right) => right.createdAt - left.createdAt);
  console.info(LOG_PREFIX, 'Remote backup list parsed', { count: files.length });
  return files;
}

export async function uploadWebDavBackupFile(
  config: WebDavBackupConfig,
  fileName: string,
  contents: string,
): Promise<RemoteBackupFile> {
  await ensureWebDavBackupFolder(config);
  const response = await request(config, 'PUT', contents, backupVersionTargetUrl(config, fileName));
  return { id: fileName, name: fileName, createdAt: backupVersionCreatedAt(fileName)!, ...metadata(response) };
}

export async function downloadWebDavBackupFile(config: WebDavBackupConfig, fileName: string): Promise<string> {
  return (await request(config, 'GET', undefined, backupVersionTargetUrl(config, fileName))).text();
}

export async function deleteWebDavBackupFile(config: WebDavBackupConfig, fileName: string): Promise<boolean> {
  const response = await request(config, 'DELETE', undefined, backupVersionTargetUrl(config, fileName));
  return response.status !== 404;
}
