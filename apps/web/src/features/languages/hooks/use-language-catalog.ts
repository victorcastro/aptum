'use client';

import { useCallback } from 'react';

import {
  useListLanguageLevels,
  useListLanguages
} from '@/lib/api/generated/endpoints/commons/commons';
import type { LanguageLevelOption } from '@/lib/api/generated/models';

const STATIC_QUERY = { staleTime: Infinity, gcTime: Infinity, refetchOnWindowFocus: false };

export const NATIVE_LEVEL = 'Native';

export function useLanguages() {
  return useListLanguages({ query: STATIC_QUERY });
}

export function useLanguageLevels() {
  return useListLanguageLevels({ query: STATIC_QUERY });
}

export function languageLevelLabel(level: LanguageLevelOption): string {
  return level.code === level.name ? level.code : `${level.code} - ${level.name}`;
}

export function useLanguageLevelLabel() {
  const { data } = useLanguageLevels();
  return useCallback(
    (code: string): string => {
      const level = data?.find((option) => option.code === code);
      return level ? languageLevelLabel(level) : code;
    },
    [data]
  );
}
