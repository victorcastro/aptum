'use client';

import { useListDegrees } from '@/lib/api/generated/endpoints/commons/commons';

export function useDegrees() {
  return useListDegrees({
    query: { staleTime: Infinity, gcTime: Infinity, refetchOnWindowFocus: false }
  });
}
