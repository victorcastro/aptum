'use client';

import { redirect } from 'next/navigation';

import { Skeleton } from '@/components/ui/skeleton';
import { usePermissions } from '@/features/auth/hooks/use-current-user';
import { useAdminNavItems } from '../hooks/use-admin-nav';
import { AdminGuard } from './admin-guard';

export function AdminIndexRedirect() {
  const { isPending } = usePermissions();
  const items = useAdminNavItems();

  if (isPending) return <Skeleton aria-label='Loading' className='h-64 w-full' />;
  if (items[0]) redirect(items[0].url);
  return <AdminGuard permissions={[]}>{null}</AdminGuard>;
}
