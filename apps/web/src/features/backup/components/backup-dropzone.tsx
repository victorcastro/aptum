'use client';

import { useEffect, useId, useState, type DragEvent } from 'react';

import { Icons } from '@/components/icons';
import { buttonVariants } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { cn } from '@/lib/utils';
import { MAX_BACKUP_BYTES } from '../lib/backup-file';

const MAX_MEGABYTES = MAX_BACKUP_BYTES / (1024 * 1024);

function ignoreStrayDrop(event: globalThis.DragEvent) {
  event.preventDefault();
}

interface BackupDropzoneProps {
  fileName?: string;
  error?: string;
  isReading: boolean;
  onFile: (file: File) => void;
}

export function BackupDropzone({ fileName, error, isReading, onFile }: BackupDropzoneProps) {
  const id = useId();
  const [isDragging, setIsDragging] = useState(false);
  const isOver = isDragging && !isReading;

  useEffect(() => {
    window.addEventListener('dragover', ignoreStrayDrop);
    window.addEventListener('drop', ignoreStrayDrop);
    return () => {
      window.removeEventListener('dragover', ignoreStrayDrop);
      window.removeEventListener('drop', ignoreStrayDrop);
    };
  }, []);

  const onDrop = (event: DragEvent<HTMLInputElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files[0];
    if (file && !isReading) onFile(file);
  };

  const Icon = isReading ? Icons.spinner : error ? Icons.alertCircle : Icons.upload;
  const title = isReading
    ? 'Reading the backup…'
    : isOver
      ? 'Drop the file here'
      : 'Drag your backup file here';

  return (
    <div className='flex flex-col gap-2'>
      <div
        className={cn(
          'border-muted-foreground/40 relative flex min-h-52 flex-col items-center justify-center gap-4 rounded-xl border border-dashed p-6 text-center transition-colors',
          'has-focus-visible:border-ring has-focus-visible:ring-ring/50 has-focus-visible:ring-3',
          !isReading && 'hover:border-primary/60 hover:bg-muted/50',
          error && 'border-destructive/60',
          isOver && 'border-primary bg-primary/10'
        )}
      >
        <input
          type='file'
          className='absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-progress'
          accept='.json,application/json'
          aria-label='Backup file'
          aria-invalid={error !== undefined || undefined}
          aria-describedby={error ? `${id}-hint ${id}-error` : `${id}-hint`}
          disabled={isReading}
          onDragEnter={() => setIsDragging(true)}
          onDragLeave={() => setIsDragging(false)}
          onDrop={onDrop}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) onFile(file);
          }}
        />
        <span
          className={cn(
            'bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-full transition-colors',
            error && 'bg-destructive/10 text-destructive',
            isOver && 'bg-primary text-primary-foreground'
          )}
        >
          <Icon aria-hidden className={cn('size-6', isReading && 'animate-spin')} />
        </span>
        <span className='flex max-w-full flex-col gap-1'>
          <span className='font-medium' role='status'>
            {title}
          </span>
          <span id={`${id}-hint`} className='text-muted-foreground text-xs break-all'>
            {fileName ?? `Aptum-backup file (.json), up to ${MAX_MEGABYTES} MB`}
          </span>
        </span>
        <span
          className={cn(
            buttonVariants({ variant: 'outline', size: 'sm' }),
            (isReading || isOver) && 'invisible'
          )}
        >
          {error ? 'Choose another file' : 'Browse files'}
        </span>
      </div>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  );
}
