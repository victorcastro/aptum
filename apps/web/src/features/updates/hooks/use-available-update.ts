import { useQuery } from '@tanstack/react-query';

import { useReadCurrentUser } from '@/lib/api/generated/endpoints/users/users';
import { AVAILABLE_UPDATE_KEY, readAvailableUpdate } from '../lib/updates-client';

const HOUR_MS = 60 * 60 * 1000;

export function useAvailableUpdate(): string | null {
  const { data: user } = useReadCurrentUser();
  const { data } = useQuery({
    queryKey: AVAILABLE_UPDATE_KEY,
    queryFn: readAvailableUpdate,
    enabled: user?.role === 'admin',
    staleTime: HOUR_MS,
    retry: false
  });
  return data ?? null;
}
