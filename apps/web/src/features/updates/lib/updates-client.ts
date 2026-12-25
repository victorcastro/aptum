import * as z from 'zod';

import { detailOf } from '@/lib/api/details';

export const AVAILABLE_UPDATE_KEY = ['available-update'];

const CHECK_FAILED = 'Could not check for updates. Try again later.';
const updateSchema = z.object({ available: z.string().nullable() });

export async function readAvailableUpdate(): Promise<string | null> {
  const response = await fetch('/api/updates');
  if (!response.ok) return null;
  const parsed = updateSchema.safeParse(await response.json().catch(() => null));
  return parsed.success ? parsed.data.available : null;
}

export async function checkForUpdate(): Promise<string | null> {
  const response = await fetch('/api/updates', { method: 'POST' }).catch(() => null);
  const body: unknown = await response?.json().catch(() => null);
  if (!response?.ok) throw new Error(detailOf(body) ?? CHECK_FAILED);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) throw new Error(CHECK_FAILED);
  return parsed.data.available;
}
