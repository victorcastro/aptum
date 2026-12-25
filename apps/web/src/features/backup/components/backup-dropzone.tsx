import { FileDropzone } from '@/components/file-dropzone';
import { MAX_BACKUP_BYTES } from '../lib/backup-file';

const MAX_MEGABYTES = MAX_BACKUP_BYTES / (1024 * 1024);

interface BackupDropzoneProps {
  fileName?: string;
  error?: string;
  isReading: boolean;
  onFile: (file: File) => void;
}

export function BackupDropzone(props: BackupDropzoneProps) {
  return (
    <FileDropzone
      label='Backup file'
      accept='.json,application/json'
      hint={`Aptum-backup file (.json), up to ${MAX_MEGABYTES} MB`}
      prompt='Drag your backup file here'
      readingText='Reading the backup…'
      {...props}
    />
  );
}
