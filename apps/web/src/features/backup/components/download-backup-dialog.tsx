'use client';

import { useId, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Field, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field';
import { LoadingButton } from '@/components/ui/loading-button';
import { errorMessage } from '@/lib/api/errors';
import { exportMyBackup } from '@/lib/api/generated/endpoints/backup/backup';
import type { CVSummary } from '@/lib/api/generated/models';
import { downloadBlob } from '@/lib/download';
import { backupBlob, backupFilename } from '../lib/backup-file';

interface DownloadBackupDialogProps {
  cvs: CVSummary[];
  onClose: () => void;
}

export function DownloadBackupDialog({ cvs, onClose }: DownloadBackupDialogProps) {
  const baseId = useId();
  const [excluded, setExcluded] = useState<string[]>([]);
  const [working, setWorking] = useState(false);
  const chosen = cvs.filter((cv) => !excluded.includes(cv.id));

  const toggle = (id: string, checked: boolean) =>
    setExcluded((ids) => (checked ? ids.filter((other) => other !== id) : [...ids, id]));

  const download = async () => {
    setWorking(true);
    try {
      const backup = await exportMyBackup({ cv_ids: chosen.map((cv) => cv.id) });
      downloadBlob(backupBlob(backup), backupFilename());
      toast.success('Backup downloaded');
      onClose();
    } catch (error) {
      toast.error(errorMessage(error, 'Could not create the backup'));
      setWorking(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !working && onClose()}>
      <DialogContent showCloseButton={!working}>
        <DialogHeader>
          <DialogTitle>Download backup</DialogTitle>
          <DialogDescription>
            Anyone who opens the file can read your CVs, with your phone and email. Keep it in a
            safe place.
          </DialogDescription>
        </DialogHeader>
        <FieldSet>
          <FieldLegend variant='label'>CVs to include</FieldLegend>
          {cvs.map((cv) => {
            const id = `${baseId}-${cv.id}`;
            return (
              <Field key={cv.id} orientation='horizontal'>
                <Checkbox
                  id={id}
                  checked={!excluded.includes(cv.id)}
                  disabled={working}
                  onCheckedChange={(checked) => toggle(cv.id, checked)}
                />
                <FieldLabel htmlFor={id} className='min-w-0'>
                  <span className='truncate'>{cv.name}</span>
                </FieldLabel>
              </Field>
            );
          })}
        </FieldSet>
        <DialogFooter>
          <Button variant='outline' disabled={working} onClick={onClose}>
            Cancel
          </Button>
          <LoadingButton
            loading={working}
            disabled={chosen.length === 0}
            onClick={() => void download()}
          >
            Download
          </LoadingButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
