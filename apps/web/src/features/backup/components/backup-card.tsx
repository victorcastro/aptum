'use client';

import { useState } from 'react';

import { Icons } from '@/components/icons';
import { SectionLoadError } from '@/components/section/section-table';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useCvs } from '@/features/cvs/hooks/use-cvs';
import { DownloadBackupDialog } from './download-backup-dialog';
import { RestoreBackupDialog } from './restore-backup-dialog';

export function BackupCard() {
  const { userQuery, list, cvs, currentQuery, current, canCreate, isPending } = useCvs();
  const [dialog, setDialog] = useState<'download' | 'restore' | null>(null);
  const failed = [userQuery, list, currentQuery].find((query) => query.isError && !query.data);
  const isReady = !isPending && !failed;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Backup</CardTitle>
        <CardDescription>
          Save your CVs in a file. You can restore it here or in another Aptum.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {failed ? (
          <SectionLoadError error={failed.error} onRetry={() => void failed.refetch()} />
        ) : (
          <div className='flex flex-wrap gap-2'>
            <Button variant='outline' disabled={!isReady} onClick={() => setDialog('download')}>
              <Icons.download />
              Download backup
            </Button>
            <Button variant='outline' disabled={!isReady} onClick={() => setDialog('restore')}>
              <Icons.upload />
              Restore backup
            </Button>
          </div>
        )}
      </CardContent>
      {dialog === 'download' && <DownloadBackupDialog cvs={cvs} onClose={() => setDialog(null)} />}
      {dialog === 'restore' && current && (
        <RestoreBackupDialog
          cvs={cvs}
          currentId={current.id}
          canAdd={canCreate}
          onClose={() => setDialog(null)}
        />
      )}
    </Card>
  );
}
