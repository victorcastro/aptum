'use client';

import { useQueryClient } from '@tanstack/react-query';

import { useCurrentUser } from '@/features/auth/hooks/use-current-user';
import { can } from '@/features/auth/lib/permissions';
import {
  getReadMyProfileQueryKey,
  useReadMyProfile
} from '@/lib/api/generated/endpoints/profile/profile';
import {
  getListMyProfilesQueryKey,
  useListMyProfiles
} from '@/lib/api/generated/endpoints/profiles/profiles';
import type { ProfileSummary } from '@/lib/api/generated/models';
import { MAX_PROFILES } from '@/lib/profile/constants';

const NO_PROFILES: ProfileSummary[] = [];

export function useProfiles() {
  const userQuery = useCurrentUser();
  const list = useListMyProfiles();
  const currentQuery = useReadMyProfile();
  const profiles = list.data ?? NO_PROFILES;
  const canCreate = can(userQuery.data, 'profile:manage_multiple');
  return {
    userQuery,
    list,
    profiles,
    currentQuery,
    current: currentQuery.data,
    canCreate,
    isFull: profiles.length >= MAX_PROFILES,
    visible: canCreate || profiles.length > 1,
    isPending: userQuery.isPending || list.isPending || currentQuery.isPending
  };
}

export function useInvalidateProfiles() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: getListMyProfilesQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getReadMyProfileQueryKey() })
    ]);
}
