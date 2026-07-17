export interface VaultRecord {
  version: 1;
  iterations: number;
  salt: string;
  iv: string;
  payload: string;
}

export interface VaultBackupEnvelope {
  format: 'o2fa-vault-backup';
  version: 1;
  exportedAt: number;
  vault: VaultRecord;
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function isBase64(value: unknown): value is string {
  if (typeof value !== 'string' || !value.length) return false;
  try {
    const bytes = fromBase64(value);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary) === value;
  } catch {
    return false;
  }
}

export function isVaultRecord(value: unknown): value is VaultRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<VaultRecord>;
  if (record.version !== 1 || !Number.isInteger(record.iterations) || (record.iterations ?? 0) <= 0) return false;
  if (!isBase64(record.salt) || !isBase64(record.iv) || !isBase64(record.payload)) return false;
  return fromBase64(record.salt).byteLength >= 16
    && fromBase64(record.iv).byteLength === 12
    && fromBase64(record.payload).byteLength >= 16;
}

export function isVaultBackupEnvelope(value: unknown): value is VaultBackupEnvelope {
  if (!value || typeof value !== 'object') return false;
  const envelope = value as Partial<VaultBackupEnvelope>;
  return envelope.format === 'o2fa-vault-backup'
    && envelope.version === 1
    && Number.isFinite(envelope.exportedAt)
    && isVaultRecord(envelope.vault);
}
