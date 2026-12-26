'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { SectionLoadError } from '@/components/section/section-table';
import { LoadingButton } from '@/components/ui/loading-button';
import { Skeleton } from '@/components/ui/skeleton';
import { useReadCurrentUser } from '@/lib/api/generated/endpoints/users/users';
import { safeNextPath } from '@/lib/auth/constants';
import { endSession } from '@/lib/auth/session-client';
import { ChangePasswordForm } from './change-password-form';

export function ForcedPasswordChange() {
  const nextPath = safeNextPath(useSearchParams().get('next'));
  const user = useReadCurrentUser();
  const [signingOut, setSigningOut] = useState(false);
  const done = user.data?.must_change_password === false;

  useEffect(() => {
    if (done) window.location.replace(nextPath);
  }, [done, nextPath]);

  if (user.isError) {
    return <SectionLoadError error={user.error} onRetry={() => void user.refetch()} />;
  }
  if (!user.data || done) return <Skeleton aria-label='Loading' className='h-64 w-full' />;

  return (
    <div className='flex flex-col gap-4'>
      <p className='text-muted-foreground text-sm'>
        Signed in as <span className='text-foreground break-all'>{user.data.email}</span>
      </p>
      <ChangePasswordForm
        email={user.data.email}
        className='w-full'
        onChanged={() => window.location.replace(nextPath)}
      />
      <LoadingButton
        type='button'
        variant='ghost'
        loading={signingOut}
        onClick={() => {
          setSigningOut(true);
          void endSession('signed-out');
        }}
      >
        Sign out
      </LoadingButton>
    </div>
  );
}
