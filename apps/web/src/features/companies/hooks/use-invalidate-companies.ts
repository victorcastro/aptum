'use client';

import { useQueryClient } from '@tanstack/react-query';

import { useInvalidateProfile } from '@/features/profile/hooks/use-profile';
import { getSearchCompaniesQueryKey } from '@/lib/api/generated/endpoints/companies/companies';

export function useInvalidateCompanies() {
  const queryClient = useQueryClient();
  const invalidateProfile = useInvalidateProfile();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: getSearchCompaniesQueryKey() }),
      invalidateProfile()
    ]);
}
