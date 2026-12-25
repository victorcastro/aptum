import { useQuery } from '@tanstack/react-query';
import * as z from 'zod';

import { useReadCurrentUser } from '@/lib/api/generated/endpoints/users/users';

const HOUR_MS = 60 * 60 * 1000;
const updateSchema = z.object({ available: z.string().nullable() });

async function readAvailableUpdate(): Promise<string | null> {
  const response = await fetch('/api/updates');
  if (!response.ok) return null;
  const parsed = updateSchema.safeParse(await response.json().catch(() => null));
  return parsed.success ? parsed.data.available : null;
}

export function useAvailableUpdate(): string | null {
  const { data: user } = useReadCurrentUser();
  const { data } = useQuery({
    queryKey: ['available-update'],
    queryFn: readAvailableUpdate,
    enabled: user?.role === 'admin',
    staleTime: HOUR_MS,
    retry: false
  });
  return data ?? null;
}
