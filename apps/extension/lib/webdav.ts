import { backupTargetUrl, type BackupMetadata, type WebDavBackupConfig } from './backup';

export class WebDavBackupError extends Error {
  constructor(message: string, public readonly status?: number, options?: ErrorOptions) {
    super(message, options);
    this.name = 'WebDavBackupError';
  }
}

function base64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

async function request(config: WebDavBackupConfig, method: 'HEAD' | 'GET' | 'PUT', body?: string): Promise<Response> {
  const headers = new Headers();
  if (config.username || config.password) headers.set('Authorization', `Basic ${base64Utf8(`${config.username}:${config.password}`)}`);
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  let response: Response;
  try {
    response = await fetch(backupTargetUrl(config), { method, headers, ...(body === undefined ? {} : { body }) });
  } catch (error) {
    throw new WebDavBackupError('Unable to connect to WebDAV', undefined, { cause: error });
  }
  if (!response.ok && !(method === 'HEAD' && response.status === 404)) {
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
  const response = await request(config, 'PUT', contents);
  return metadata(response);
}

export async function downloadWebDavBackup(config: WebDavBackupConfig): Promise<string> {
  const response = await request(config, 'GET');
  return response.text();
}
