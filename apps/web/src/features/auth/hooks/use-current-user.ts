'use client';

import { useQueryClient } from '@tanstack/react-query';

import {
  getReadCurrentUserQueryKey,
  useReadCurrentUser
} from '@/lib/api/generated/endpoints/users/users';
import { can, canAny, type Permission } from '../lib/permissions';

export function useCurrentUser() {
  return useReadCurrentUser();
}

export function usePermissions() {
  const { data: user, isPending } = useReadCurrentUser();
  return {
    user,
    isPending,
    can: (permission: Permission) => can(user, permission),
    canAny: (permissions: readonly Permission[]) => canAny(user, permissions)
  };
}

export function useRefreshCurrentUser() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: getReadCurrentUserQueryKey() });
}
