'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { toast } from 'sonner';

import { OptionCombobox } from '@/components/forms/option-combobox';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { LoadingButton } from '@/components/ui/loading-button';
import { reloadForProfileChange } from '@/features/auth/lib/session-client';
import { useDegrees } from '@/features/educations/hooks/use-degrees';
import { errorMessage } from '@/lib/api/errors';
import { ApiError } from '@/lib/api/fetcher';
import { previewMyBackup, restoreMyBackup } from '@/lib/api/generated/endpoints/backup/backup';
import type { BackupFile, BackupPreview, ProfileSummary } from '@/lib/api/generated/models';
import { MAX_PROFILES } from '@/lib/profile/constants';
import { BackupFileError, DAMAGED_BACKUP_MESSAGE, readBackupFile } from '../lib/backup-file';
import {
  choiceErrors,
  finalCount,
  isOverLimit,
  suggestedChoice,
  toRestoreChoices,
  type Choice
} from '../lib/restore-plan';
import { BackupDropzone } from './backup-dropzone';
import { RestoreProfileItem } from './restore-profile-item';

interface Opened {
  backup: BackupFile;
  preview: BackupPreview;
}

interface RestoreBackupDialogProps {
  profiles: ProfileSummary[];
  currentId: number;
  canAdd: boolean;
  onClose: () => void;
}

function fileErrorMessage(error: unknown): string {
  if (error instanceof BackupFileError) return error.message;
  if (error instanceof ApiError && error.status === 422) return DAMAGED_BACKUP_MESSAGE;
  return errorMessage(error, 'Could not read the backup');
}

export function RestoreBackupDialog({
  profiles,
  currentId,
  canAdd,
  onClose
}: RestoreBackupDialogProps) {
  const id = useId();
  const queryClient = useQueryClient();
  const degreeCatalog = useDegrees();
  const [opened, setOpened] = useState<Opened | null>(null);
  const [fileName, setFileName] = useState<string>();
  const [fileError, setFileError] = useState<string>();
  const [choices, setChoices] = useState<Choice[]>([]);
  const [degrees, setDegrees] = useState<Record<string, number>>({});
  const [confirming, setConfirming] = useState(false);
  const [working, setWorking] = useState(false);

  const previews = opened?.preview.profiles ?? [];
  const restored = previews.filter((_, index) => choices[index]?.target !== 'skip');
  const missingDegrees = [...new Set(restored.flatMap((preview) => preview.missing_degrees))];
  const errors = choiceErrors(choices, profiles);
  const overLimit = isOverLimit(choices, profiles);
  const isReady =
    restored.length > 0 &&
    !overLimit &&
    errors.every((error) => error === undefined) &&
    missingDegrees.every((name) => degrees[name] !== undefined);
  const deleted = profiles.filter((profile) =>
    choices.some(
      (choice, index) =>
        choice.target === profile.id && previews[index].suggested_profile_id !== profile.id
    )
  );
  const degreeOptions = (degreeCatalog.data ?? []).flatMap((group) =>
    group.options.map((degree) => ({
      value: degree.id,
      label: degree.name,
      keywords: group.heading
    }))
  );

  const openFile = async (file: File) => {
    setFileError(undefined);
    setFileName(file.name);
    setWorking(true);
    try {
      const backup = await readBackupFile(file);
      const preview = await previewMyBackup(backup);
      setOpened({ backup, preview });
      setChoices(preview.profiles.map(suggestedChoice));
    } catch (error) {
      setFileError(fileErrorMessage(error));
    }
    setWorking(false);
  };

  const chooseAnother = () => {
    setOpened(null);
    setFileName(undefined);
    setChoices([]);
    setDegrees({});
  };

  const restore = async () => {
    if (!opened) return;
    setWorking(true);
    try {
      await restoreMyBackup({
        backup: opened.backup,
        profiles: toRestoreChoices(choices),
        degrees: Object.fromEntries(missingDegrees.map((name) => [name, degrees[name]]))
      });
    } catch (error) {
      toast.error(errorMessage(error, 'Could not restore the backup'));
      setConfirming(false);
      setWorking(false);
      return;
    }
    if (choices.some((choice) => choice.target === currentId)) {
      reloadForProfileChange(currentId, 'Backup restored.');
      return;
    }
    void queryClient.invalidateQueries();
    toast.success('Backup restored');
    onClose();
  };

  const updateChoice = (index: number, choice: Choice) =>
    setChoices((all) => all.map((other, position) => (position === index ? choice : other)));

  const title = confirming ? 'Replace these profiles?' : 'Restore backup';
  const description = confirming
    ? 'Their current CVs are deleted for good. This cannot be undone.'
    : opened
      ? 'Choose what to do with each profile of the backup.'
      : 'Open a backup downloaded from Aptum. Nothing changes until you confirm.';

  return (
    <Dialog open onOpenChange={(open) => !open && !working && onClose()}>
      <DialogContent
        showCloseButton={!working}
        className='max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-lg'
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className='-mx-4 overflow-y-auto px-4 py-1'>
          {!opened && (
            <BackupDropzone
              fileName={fileName}
              error={fileError}
              isReading={working}
              onFile={(file) => void openFile(file)}
            />
          )}
          {opened && confirming && (
            <ul className='list-disc pl-5'>
              {deleted.map((profile) => (
                <li key={profile.id} className='break-words'>
                  {profile.name}
                </li>
              ))}
            </ul>
          )}
          {opened && !confirming && (
            <div className='flex flex-col gap-4'>
              <div className='bg-muted/50 flex items-center gap-3 rounded-lg p-3'>
                <Icons.post aria-hidden className='text-muted-foreground size-5 shrink-0' />
                <p className='min-w-0 flex-1 truncate' title={fileName}>
                  {fileName}
                </p>
                <Button size='sm' variant='ghost' disabled={working} onClick={chooseAnother}>
                  Change file
                </Button>
              </div>
              <ul className='flex flex-col gap-3'>
                {previews.map((preview, index) => (
                  <RestoreProfileItem
                    key={preview.index}
                    preview={preview}
                    profiles={profiles}
                    choice={choices[index]}
                    error={errors[index]}
                    canAdd={canAdd}
                    onChange={(choice) => updateChoice(index, choice)}
                  />
                ))}
              </ul>
              <p
                role='status'
                className={overLimit ? 'text-destructive' : 'text-muted-foreground tabular-nums'}
              >
                You will have {finalCount(choices, profiles)} of {MAX_PROFILES} profiles.
                {overLimit && ' Replace or leave out some of them.'}
              </p>
              {missingDegrees.length > 0 && (
                <div className='flex flex-col gap-3'>
                  <p>
                    These degrees are not in the list of this installation. Choose the closest one.
                  </p>
                  {missingDegrees.map((name, index) => (
                    <Field key={name}>
                      <FieldLabel htmlFor={`${id}-degree-${index}`}>{name}</FieldLabel>
                      <OptionCombobox
                        id={`${id}-degree-${index}`}
                        value={degrees[name] ?? null}
                        options={degreeOptions}
                        placeholder='Choose a degree'
                        onChange={(value) =>
                          value !== null && setDegrees((all) => ({ ...all, [name]: value }))
                        }
                      />
                    </Field>
                  ))}
                  {degreeCatalog.isError && (
                    <div>
                      <p className='text-destructive'>Could not load the degrees.</p>
                      <Button
                        size='sm'
                        variant='outline'
                        onClick={() => void degreeCatalog.refetch()}
                      >
                        Try again
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button
            variant='outline'
            disabled={working}
            onClick={() => (confirming ? setConfirming(false) : onClose())}
          >
            {confirming ? 'Back' : 'Cancel'}
          </Button>
          {opened && (
            <LoadingButton
              variant={confirming ? 'destructive' : 'default'}
              loading={working}
              disabled={!isReady}
              onClick={() =>
                deleted.length > 0 && !confirming ? setConfirming(true) : void restore()
              }
            >
              {confirming ? 'Replace and restore' : 'Restore'}
            </LoadingButton>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
