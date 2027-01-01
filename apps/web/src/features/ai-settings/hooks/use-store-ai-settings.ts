'use client';

import { useQueryClient } from '@tanstack/react-query';

import { getReadMyAiSettingsQueryKey } from '@/lib/api/generated/endpoints/users/users';
import type { AiSettingsRead } from '@/lib/api/generated/models';

export function useStoreAiSettings() {
  const queryClient = useQueryClient();
  return (settings: AiSettingsRead) => {
    queryClient.setQueryData(getReadMyAiSettingsQueryKey(), settings);
  };
}
