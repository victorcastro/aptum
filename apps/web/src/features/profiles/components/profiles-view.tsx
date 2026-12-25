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
import { reloadForProfileChange } from '@/features/auth/lib/session-client';
import { errorMessage } from '@/lib/api/errors';
import {
  deleteMyProfile,
  setMyDefaultProfile
} from '@/lib/api/generated/endpoints/profiles/profiles';
import type { ProfileSummary } from '@/lib/api/generated/models';
import { MAX_PROFILES } from '@/lib/profile/constants';
import { useInvalidateProfiles, useProfiles } from '../hooks/use-profiles';
import { switchProfile } from '../lib/switch-profile';
import { ProfileFormDialog } from './profile-form-dialog';

type Dialog = { kind: 'create' } | { kind: 'rename' | 'delete'; profile: ProfileSummary } | null;

export function ProfilesView() {
  const {
    userQuery,
    list,
    profiles,
    currentQuery,
    current,
    canCreate,
    isFull,
    visible,
    isPending
  } = useProfiles();
  const invalidateProfiles = useInvalidateProfiles();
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
        title='Your account has one profile'
        description='Creating more is not available for your account.'
      />
    );
  }

  if (!current) {
    return (
      <SectionLoadError error={currentQuery.error} onRetry={() => void currentQuery.refetch()} />
    );
  }

  const makeDefault = async (profile: ProfileSummary) => {
    setWorking(true);
    try {
      await setMyDefaultProfile(profile.id);
      toast.success(`${profile.name} is now your default profile`);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not change the default profile'));
    }
    await invalidateProfiles();
    setWorking(false);
  };

  const remove = async (profile: ProfileSummary) => {
    setWorking(true);
    try {
      await deleteMyProfile(profile.id);
      if (profile.id === current.id) {
        reloadForProfileChange(null, `${profile.name} was deleted. This is your default profile.`);
        return;
      }
      toast.success(`${profile.name} deleted`);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not delete the profile'));
    }
    await invalidateProfiles();
    setWorking(false);
    setDialog(null);
  };

  const deleting = dialog?.kind === 'delete' ? dialog.profile : null;

  return (
    <div className='grid max-w-3xl gap-4'>
      <Card>
        <CardHeader>
          <CardTitle>Your profiles</CardTitle>
          <CardDescription>
            Each profile has its own CV and default template. New tabs open the default profile.
          </CardDescription>
          {canCreate && (
            <CardAction>
              <Button
                size='sm'
                disabled={isFull || working}
                onClick={() => setDialog({ kind: 'create' })}
              >
                <Icons.add />
                Add profile
              </Button>
            </CardAction>
          )}
        </CardHeader>
        <CardContent>
          <ItemGroup className='gap-2'>
            {profiles.map((profile) => {
              const isCurrent = profile.id === current.id;
              return (
                <Item
                  key={profile.id}
                  role='listitem'
                  aria-label={profile.name}
                  variant='outline'
                  className={isCurrent ? 'bg-muted/40' : undefined}
                >
                  <ItemContent className='min-w-0'>
                    <ItemTitle className='w-full min-w-0'>
                      <span className='truncate'>{profile.name}</span>
                      {isCurrent && <Badge variant='secondary'>Current</Badge>}
                      {profile.is_default && <Badge variant='outline'>Default</Badge>}
                    </ItemTitle>
                    <ItemDescription className='truncate'>
                      {profile.headline || 'No headline yet'}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions className='flex-wrap'>
                    {!isCurrent && (
                      <Button
                        size='sm'
                        variant='outline'
                        disabled={working}
                        onClick={() => switchProfile(profile)}
                      >
                        Switch
                      </Button>
                    )}
                    {!profile.is_default && (
                      <Button
                        size='sm'
                        variant='ghost'
                        disabled={working}
                        onClick={() => void makeDefault(profile)}
                      >
                        Make default
                      </Button>
                    )}
                    <Button
                      size='icon-sm'
                      variant='ghost'
                      aria-label={`Rename ${profile.name}`}
                      disabled={working}
                      onClick={() => setDialog({ kind: 'rename', profile })}
                    >
                      <Icons.edit />
                    </Button>
                    <Button
                      size='icon-sm'
                      variant='ghost'
                      aria-label={`Delete ${profile.name}`}
                      title={
                        profile.is_default ? 'Make another profile the default first' : undefined
                      }
                      className='text-destructive hover:text-destructive dark:hover:text-destructive'
                      disabled={working || profile.is_default}
                      onClick={() => setDialog({ kind: 'delete', profile })}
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
            {profiles.length} of {MAX_PROFILES} profiles
          </span>
        </CardFooter>
      </Card>
      {(dialog?.kind === 'create' || dialog?.kind === 'rename') && (
        <ProfileFormDialog
          profile={dialog.kind === 'rename' ? dialog.profile : undefined}
          profiles={profiles}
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
        title={`Delete ${deleting?.name ?? 'this profile'}?`}
        description='Its whole CV is deleted for good. This cannot be undone.'
        confirmLabel='Delete profile'
      />
    </div>
  );
}
