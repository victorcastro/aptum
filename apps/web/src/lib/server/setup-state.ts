import type * as z from 'zod';

import { DATABASE_UNAVAILABLE_DETAIL, detailOf } from '@/lib/api/details';
import { SetupStatusResponse } from '@/lib/api/generated/zod/setup/setup.zod';
import { apiUrl } from './runtime-config';

const STATUS_TIMEOUT_MS = 5_000;
const INSTALLED_TTL_MS = 30_000;

export type UnavailableReason = 'api' | 'database';

let installedUntil = 0;

export function resetSetupStateCache(): void {
  installedUntil = 0;
}

type SetupStatus = z.infer<typeof SetupStatusResponse>;

export type SetupStatusResult =
  | { kind: 'ready'; status: SetupStatus }
  | { kind: 'unavailable'; reason: UnavailableReason };

function unavailable(reason: UnavailableReason): SetupStatusResult {
  installedUntil = 0;
  return { kind: 'unavailable', reason };
}

export async function readSetupStatus(): Promise<SetupStatusResult> {
  try {
    const response = await fetch(`${apiUrl()}/setup/status`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(STATUS_TIMEOUT_MS)
    });
    const body: unknown = await response.json().catch(() => null);
    if (response.status === 503 && detailOf(body) === DATABASE_UNAVAILABLE_DETAIL) {
      console.error('[setup] the API cannot reach its database');
      return unavailable('database');
    }
    const parsed = SetupStatusResponse.safeParse(body);
    if (!response.ok || !parsed.success) {
      console.error(`[setup] /setup/status answered ${response.status} with an unexpected body`);
      return unavailable('api');
    }
    installedUntil = parsed.data.state === 'installed' ? Date.now() + INSTALLED_TTL_MS : 0;
    return { kind: 'ready', status: parsed.data };
  } catch (error) {
    console.error('[setup] the API is not reachable', error);
    return unavailable('api');
  }
}

export type InstallationState = 'installed' | 'pending' | 'unavailable';

export async function readInstallationState({
  fresh
}: {
  fresh: boolean;
}): Promise<InstallationState> {
  if (!fresh && Date.now() < installedUntil) return 'installed';
  const result = await readSetupStatus();
  if (result.kind === 'unavailable') return 'unavailable';
  return result.status.state === 'installed' ? 'installed' : 'pending';
}
