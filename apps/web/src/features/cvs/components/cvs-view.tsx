'use client';

import { useState } from 'react';
import { toast } from 'sonner';

import { Icons } from '@/components/icons';
import { AlertModal } from '@/components/modal/alert-modal';
import { SectionEmpty, SectionLoadError } from '@/components/section/section-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle
} from '@/components/ui/item';
import { Skeleton } from '@/components/ui/skeleton';
import { reloadForCvChange } from '@/lib/auth/session-client';
import { errorMessage } from '@/lib/api/errors';
import { deleteMyCv, setMyDefaultCv } from '@/lib/api/generated/endpoints/cvs/cvs';
import type { CVSummary } from '@/lib/api/generated/models';
import { MAX_CVS } from '@/lib/cvs/constants';
import { useInvalidateCvs, useCvs } from '../hooks/use-cvs';
import { switchCv } from '../lib/switch-cv';
import { CvFormDialog } from './cv-form-dialog';

type Dialog = { kind: 'create' } | { kind: 'rename' | 'delete'; cv: CVSummary } | null;

export function CvsView() {
  const { userQuery, list, cvs, currentQuery, current, canCreate, isFull, visible, isPending } =
    useCvs();
  const invalidateCvs = useInvalidateCvs();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [working, setWorking] = useState(false);

  if (isPending) return <Skeleton aria-label='Loading' className='h-64 w-full max-w-3xl' />;
  if (!list.data) {
    return <SectionLoadError error={list.error} onRetry={() => void list.refetch()} />;
  }
  if (!visible && !userQuery.data) {
    return <SectionLoadError error={userQuery.error} onRetry={() => void userQuery.refetch()} />;
  }
  if (!visible) {
    return (
      <SectionEmpty
        icon={Icons.lock}
        title='Your account has one CV'
        description='Creating more is not available for your account.'
      />
    );
  }

  if (!current) {
    return (
      <SectionLoadError error={currentQuery.error} onRetry={() => void currentQuery.refetch()} />
    );
  }

  const makeDefault = async (cv: CVSummary) => {
    setWorking(true);
    try {
      await setMyDefaultCv(cv.id);
      toast.success(`${cv.name} is now your default CV`);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not change the default CV'));
    }
    await invalidateCvs();
    setWorking(false);
  };

  const remove = async (cv: CVSummary) => {
    setWorking(true);
    try {
      await deleteMyCv(cv.id);
      if (cv.id === current.id) {
        reloadForCvChange(null, `${cv.name} was deleted. This is your default CV.`);
        return;
      }
      toast.success(`${cv.name} deleted`);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not delete the CV'));
    }
    await invalidateCvs();
    setWorking(false);
    setDialog(null);
  };

  const deleting = dialog?.kind === 'delete' ? dialog.cv : null;

  return (
    <div className='grid max-w-3xl gap-4'>
      <Card>
        <CardHeader>
          <CardTitle>My CVs</CardTitle>
          <CardDescription>
            Each CV has its own default template. New tabs open the default CV.
          </CardDescription>
          {canCreate && (
            <CardAction>
              <Button
                size='sm'
                disabled={isFull || working}
                onClick={() => setDialog({ kind: 'create' })}
              >
                <Icons.add />
                New CV
              </Button>
            </CardAction>
          )}
        </CardHeader>
        <CardContent>
          <ItemGroup className='gap-2'>
            {cvs.map((cv) => {
              const isCurrent = cv.id === current.id;
              return (
                <Item
                  key={cv.id}
                  role='listitem'
                  aria-label={cv.name}
                  variant='outline'
                  className={isCurrent ? 'bg-muted/40' : undefined}
                >
                  <ItemContent className='min-w-0'>
                    <ItemTitle className='w-full min-w-0'>
                      <span className='truncate'>{cv.name}</span>
                      {isCurrent && <Badge variant='secondary'>Current</Badge>}
                      {cv.is_default && <Badge variant='outline'>Default</Badge>}
                    </ItemTitle>
                    <ItemDescription className='truncate'>
                      {cv.headline || 'No headline yet'}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions className='flex-wrap'>
                    {!isCurrent && (
                      <Button
                        size='sm'
                        variant='outline'
                        disabled={working}
                        onClick={() => switchCv(cv)}
                      >
                        Switch
                      </Button>
                    )}
                    {!cv.is_default && (
                      <Button
                        size='sm'
                        variant='ghost'
                        disabled={working}
                        onClick={() => void makeDefault(cv)}
                      >
                        Make default
                      </Button>
                    )}
                    <Button
                      size='icon-sm'
                      variant='ghost'
                      aria-label={`Rename ${cv.name}`}
                      disabled={working}
                      onClick={() => setDialog({ kind: 'rename', cv })}
                    >
                      <Icons.edit />
                    </Button>
                    <Button
                      size='icon-sm'
                      variant='ghost'
                      aria-label={`Delete ${cv.name}`}
                      title={cv.is_default ? 'Make another CV the default first' : undefined}
                      className='text-destructive hover:text-destructive dark:hover:text-destructive'
                      disabled={working || cv.is_default}
                      onClick={() => setDialog({ kind: 'delete', cv })}
                    >
                      <Icons.trash />
                    </Button>
                  </ItemActions>
                </Item>
              );
            })}
          </ItemGroup>
        </CardContent>
        <CardFooter>
          <span className='text-muted-foreground text-sm tabular-nums'>
            {cvs.length} of {MAX_CVS} CVs
          </span>
        </CardFooter>
      </Card>
      {(dialog?.kind === 'create' || dialog?.kind === 'rename') && (
        <CvFormDialog
          cv={dialog.kind === 'rename' ? dialog.cv : undefined}
          cvs={cvs}
          currentId={current.id}
          onClose={() => setDialog(null)}
        />
      )}
      <AlertModal
        isOpen={deleting !== null}
        onClose={() => {
          if (!working) setDialog(null);
        }}
        onConfirm={() => deleting && void remove(deleting)}
        loading={working}
        title={`Delete ${deleting?.name ?? 'this CV'}?`}
        description='It is deleted for good. This cannot be undone.'
        confirmLabel='Delete CV'
      />
    </div>
  );
}
