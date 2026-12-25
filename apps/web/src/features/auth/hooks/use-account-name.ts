'use client';

import { useQuery } from '@tanstack/react-query';

import { fullName } from '@/features/profile/lib/profile';
import { readMyProfile, useReadMyProfile } from '@/lib/api/generated/endpoints/profile/profile';
import { useListMyProfiles } from '@/lib/api/generated/endpoints/profiles/profiles';
import { PROFILE_HEADER } from '@/lib/profile/constants';

export function useAccountName(): string {
  const { data: profile } = useReadMyProfile();
  const elsewhere = profile?.is_default === false;
  const { data: profiles } = useListMyProfiles({ query: { enabled: elsewhere } });
  const defaultId = profiles?.find((item) => item.is_default)?.id;
  const { data: defaultName } = useQuery({
    queryKey: ['account-name', defaultId],
    queryFn: async ({ signal }) =>
      fullName(await readMyProfile({ signal, headers: { [PROFILE_HEADER]: String(defaultId) } })),
    enabled: elsewhere && defaultId !== undefined
  });

  if (!profile) return '';
  if (profile.is_default) return fullName(profile);
  return defaultName ?? '';
}
