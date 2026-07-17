import { AwsClient } from 'aws4fetch';
import { backupTargetUrl, type BackupMetadata, type S3BackupConfig } from './backup';

export class S3BackupError extends Error {
  constructor(message: string, public readonly status?: number, options?: ErrorOptions) {
    super(message, options);
    this.name = 'S3BackupError';
  }
}

function client(config: S3BackupConfig): AwsClient {
  if (!config.accessKeyId || !config.secretAccessKey) throw new S3BackupError('S3 credentials are required');
  return new AwsClient({
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    region: config.region,
    service: 's3',
  });
}

async function request(config: S3BackupConfig, method: 'HEAD' | 'GET' | 'PUT', body?: string): Promise<Response> {
  let response: Response;
  try {
    response = await client(config).fetch(backupTargetUrl(config), {
      method,
      ...(body === undefined ? {} : { body, headers: { 'Content-Type': 'application/json' } }),
    });
  } catch (error) {
    throw new S3BackupError('Unable to connect to S3', undefined, { cause: error });
  }
  if (!response.ok && !(method === 'HEAD' && response.status === 404)) {
    throw new S3BackupError(`S3 request failed (HTTP ${response.status})`, response.status);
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

export async function getS3BackupMetadata(config: S3BackupConfig): Promise<BackupMetadata | null> {
  const response = await request(config, 'HEAD');
  return response.status === 404 ? null : metadata(response);
}

export async function uploadS3Backup(config: S3BackupConfig, contents: string): Promise<BackupMetadata> {
  const response = await request(config, 'PUT', contents);
  return metadata(response);
}

export async function downloadS3Backup(config: S3BackupConfig): Promise<string> {
  const response = await request(config, 'GET');
  return response.text();
}
