import type { BackupFile } from '@/lib/api/generated/models';

const BACKUP_FORMAT = 'aptum-backup';
const FORMAT_VERSION = 1;
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

export const NOT_A_BACKUP_MESSAGE = 'This file is not an Aptum backup.';
export const NEWER_BACKUP_MESSAGE =
  'This backup was made with a newer version of Aptum. Update this one and try again.';
export const LARGE_BACKUP_MESSAGE = 'This file is too large to be an Aptum backup.';
export const DAMAGED_BACKUP_MESSAGE = 'This backup is damaged or was edited, so it cannot be read.';

export class BackupFileError extends Error {}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function readBackupFile(file: File): Promise<BackupFile> {
  if (file.size > MAX_BACKUP_BYTES) throw new BackupFileError(LARGE_BACKUP_MESSAGE);
  const data = parse(await file.text());
  if (
    typeof data !== 'object' ||
    data === null ||
    !('format' in data) ||
    data.format !== BACKUP_FORMAT ||
    !('format_version' in data) ||
    typeof data.format_version !== 'number'
  ) {
    throw new BackupFileError(NOT_A_BACKUP_MESSAGE);
  }
  if (data.format_version > FORMAT_VERSION) throw new BackupFileError(NEWER_BACKUP_MESSAGE);
  return data as BackupFile;
}

export function backupBlob(backup: BackupFile): Blob {
  return new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
}

export function backupFilename(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `Aptum-backup-${date.getFullYear()}-${month}-${day}.json`;
}
