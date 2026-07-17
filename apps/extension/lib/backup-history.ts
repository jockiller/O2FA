import {
  validateVaultBackup,
  type VaultBackupEnvelope,
} from './vault';

export interface BackupVersion {
  id: string;
  createdAt: number;
  backup: VaultBackupEnvelope;
}

export interface BackupVersionSummary {
  id: string;
  createdAt: number;
}

export interface BackupHistoryEnvelope {
  format: 'o2fa-backup-history';
  version: 1;
  versions: BackupVersion[];
}

function versionId(createdAt: number): string {
  return new Date(createdAt).toISOString();
}

function backupVersion(value: unknown): BackupVersion {
  if (!value || typeof value !== 'object') throw new Error('备份历史格式无效');
  const candidate = value as Partial<BackupVersion>;
  if (
    typeof candidate.id !== 'string'
    || !candidate.id
    || typeof candidate.createdAt !== 'number'
    || !Number.isFinite(candidate.createdAt)
  ) throw new Error('备份历史格式无效');
  return {
    id: candidate.id,
    createdAt: candidate.createdAt,
    backup: validateVaultBackup(candidate.backup),
  };
}

export function parseBackupHistory(value: unknown): BackupHistoryEnvelope {
  try {
    const legacy = validateVaultBackup(value);
    return {
      format: 'o2fa-backup-history',
      version: 1,
      versions: [{ id: versionId(legacy.exportedAt), createdAt: legacy.exportedAt, backup: legacy }],
    };
  } catch {
    // Continue with the versioned format.
  }

  if (!value || typeof value !== 'object') throw new Error('备份历史格式无效');
  const history = value as Partial<BackupHistoryEnvelope>;
  if (
    history.format !== 'o2fa-backup-history'
    || history.version !== 1
    || !Array.isArray(history.versions)
    || history.versions.length === 0
  ) throw new Error('备份历史格式无效');

  const versions = history.versions.map(backupVersion).sort((left, right) => right.createdAt - left.createdAt);
  if (new Set(versions.map((item) => item.id)).size !== versions.length) {
    throw new Error('备份历史包含重复版本');
  }
  return { format: 'o2fa-backup-history', version: 1, versions };
}

export function createBackupHistory(backup: VaultBackupEnvelope): BackupHistoryEnvelope {
  const validated = validateVaultBackup(backup);
  return {
    format: 'o2fa-backup-history',
    version: 1,
    versions: [{ id: versionId(validated.exportedAt), createdAt: validated.exportedAt, backup: validated }],
  };
}

export function appendBackupVersion(
  history: BackupHistoryEnvelope | undefined,
  backup: VaultBackupEnvelope,
): BackupHistoryEnvelope {
  const current = history ? parseBackupHistory(history) : undefined;
  const next = createBackupHistory(backup).versions[0]!;
  const versions = [...(current?.versions ?? []).filter((item) => item.id !== next.id), next]
    .sort((left, right) => right.createdAt - left.createdAt);
  return { format: 'o2fa-backup-history', version: 1, versions };
}

export function listBackupVersions(history: BackupHistoryEnvelope): BackupVersionSummary[] {
  return parseBackupHistory(history).versions.map(({ id, createdAt }) => ({ id, createdAt }));
}

export function selectBackupVersion(history: BackupHistoryEnvelope, id?: string): VaultBackupEnvelope {
  const versions = parseBackupHistory(history).versions;
  const selected = id ? versions.find((item) => item.id === id) : versions[0];
  if (!selected) throw new Error('找不到所选备份版本');
  return selected.backup;
}

export function removeBackupVersion(
  history: BackupHistoryEnvelope,
  id: string,
): BackupHistoryEnvelope | undefined {
  const current = parseBackupHistory(history);
  if (!current.versions.some((item) => item.id === id)) throw new Error('找不到所选备份版本');
  const versions = current.versions.filter((item) => item.id !== id);
  return versions.length
    ? { format: 'o2fa-backup-history', version: 1, versions }
    : undefined;
}
