'use client';

import { useQueryClient } from '@tanstack/react-query';

import { useRefreshCurrentUser } from '@/features/auth/hooks/use-current-user';
import {
  getListRolesQueryKey,
  getListUsersQueryKey
} from '@/lib/api/generated/endpoints/admin/admin';

export function useAfterUserChange() {
  const queryClient = useQueryClient();
  const refreshCurrentUser = useRefreshCurrentUser();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getListRolesQueryKey() }),
      refreshCurrentUser()
    ]);
}
