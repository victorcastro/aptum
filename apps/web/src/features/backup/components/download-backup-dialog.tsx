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
import type { ProfileSummary } from '@/lib/api/generated/models';
import { downloadBlob } from '@/lib/download';
import { backupBlob, backupFilename } from '../lib/backup-file';

interface DownloadBackupDialogProps {
  profiles: ProfileSummary[];
  onClose: () => void;
}

export function DownloadBackupDialog({ profiles, onClose }: DownloadBackupDialogProps) {
  const baseId = useId();
  const [excluded, setExcluded] = useState<number[]>([]);
  const [working, setWorking] = useState(false);
  const chosen = profiles.filter((profile) => !excluded.includes(profile.id));

  const toggle = (id: number, checked: boolean) =>
    setExcluded((ids) => (checked ? ids.filter((other) => other !== id) : [...ids, id]));

  const download = async () => {
    setWorking(true);
    try {
      const backup = await exportMyBackup({ profile_ids: chosen.map((profile) => profile.id) });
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
          <FieldLegend variant='label'>Profiles to include</FieldLegend>
          {profiles.map((profile) => {
            const id = `${baseId}-${profile.id}`;
            return (
              <Field key={profile.id} orientation='horizontal'>
                <Checkbox
                  id={id}
                  checked={!excluded.includes(profile.id)}
                  disabled={working}
                  onCheckedChange={(checked) => toggle(profile.id, checked)}
                />
                <FieldLabel htmlFor={id} className='min-w-0'>
                  <span className='truncate'>{profile.name}</span>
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
