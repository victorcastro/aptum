'use client';

import { useQueryClient } from '@tanstack/react-query';

import { useCurrentUser } from '@/features/auth/hooks/use-current-user';
import { can } from '@/features/auth/lib/permissions';
import {
  getListMyCvsQueryKey,
  getReadMyCvQueryKey,
  useListMyCvs,
  useReadMyCv
} from '@/lib/api/generated/endpoints/cvs/cvs';
import type { CVSummary } from '@/lib/api/generated/models';
import { MAX_CVS } from '@/lib/cvs/constants';

const NO_CVS: CVSummary[] = [];

export function useCvs() {
  const userQuery = useCurrentUser();
  const list = useListMyCvs();
  const currentQuery = useReadMyCv();
  const cvs = list.data ?? NO_CVS;
  const canCreate = can(userQuery.data, 'cv:manage_multiple');
  return {
    userQuery,
    list,
    cvs,
    currentQuery,
    current: currentQuery.data,
    canCreate,
    isFull: cvs.length >= MAX_CVS,
    visible: canCreate || cvs.length > 1,
    isPending: userQuery.isPending || list.isPending || currentQuery.isPending
  };
}

export function useInvalidateCvs() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: getListMyCvsQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getReadMyCvQueryKey() })
    ]);
}
