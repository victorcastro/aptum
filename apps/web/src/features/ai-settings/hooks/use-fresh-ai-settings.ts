'use client';

import { useReadMyAiSettings } from '@/lib/api/generated/endpoints/users/users';

export function useFreshAiSettings() {
  return useReadMyAiSettings({
    query: { refetchOnMount: 'always', refetchOnWindowFocus: 'always' }
  });
}
