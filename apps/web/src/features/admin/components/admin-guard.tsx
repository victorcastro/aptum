'use client';

import { useEffect } from 'react';

import { Icons } from '@/components/icons';
import { SectionEmpty, SectionLoadError } from '@/components/section/section-table';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrentUser } from '@/features/auth/hooks/use-current-user';
import { canAny, type Permission } from '@/features/auth/lib/permissions';
import { accountChangedOnThisLoad } from '@/features/auth/lib/session-client';
import { HOME_PATH } from '@/lib/auth/constants';

interface AdminGuardProps {
  permissions: readonly Permission[];
  children: React.ReactNode;
}

export function AdminGuard({ permissions, children }: AdminGuardProps) {
  const user = useCurrentUser();
  const denied = Boolean(user.data) && !canAny(user.data, permissions);
  const leave = denied && accountChangedOnThisLoad();

  useEffect(() => {
    if (leave) window.location.replace(HOME_PATH);
  }, [leave]);

  if (user.isPending) return <Skeleton aria-label='Loading' className='h-64 w-full' />;
  if (user.isError)
    return <SectionLoadError error={user.error} onRetry={() => void user.refetch()} />;
  if (leave) return <Skeleton aria-label='Loading' className='h-64 w-full' />;
  if (!canAny(user.data, permissions)) {
    return (
      <SectionEmpty
        icon={Icons.lock}
        title='You do not have access to this page'
        description='Ask an administrator if you need it.'
      />
    );
  }
  return children;
}
