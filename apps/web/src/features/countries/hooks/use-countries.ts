'use client';

import { useCallback } from 'react';

import { useListCountries } from '@/lib/api/generated/endpoints/commons/commons';

export function useCountries() {
  return useListCountries({
    query: { staleTime: Infinity, gcTime: Infinity, refetchOnWindowFocus: false }
  });
}

export function useCountryName() {
  const { data } = useCountries();
  return useCallback(
    (code: string | null | undefined): string => {
      if (!code) return '';
      return data?.find((country) => country.code === code)?.name ?? code;
    },
    [data]
  );
}
