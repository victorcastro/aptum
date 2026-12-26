'use client';

import { useQueryClient } from '@tanstack/react-query';

import { useInvalidateCurrentCv } from '@/features/cvs/hooks/use-current-cv';
import { getSearchCompaniesQueryKey } from '@/lib/api/generated/endpoints/companies/companies';

export function useInvalidateCompanies() {
  const queryClient = useQueryClient();
  const invalidateCurrentCv = useInvalidateCurrentCv();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: getSearchCompaniesQueryKey() }),
      invalidateCurrentCv()
    ]);
}
