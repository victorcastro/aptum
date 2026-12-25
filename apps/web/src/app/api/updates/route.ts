import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import * as z from 'zod';

import { SESSION_COOKIE } from '@/lib/auth/constants';
import { NO_STORE, detailResponse } from '@/lib/server/api-response';
import { latestVersion } from '@/lib/server/latest-version';
import { apiUrl, updateCheckEnabled } from '@/lib/server/runtime-config';
import { isNewerVersion } from '@/lib/versions';

const ACCOUNT_TIMEOUT_MS = 5_000;
const accountSchema = z.object({ role: z.string() });

async function readAccount(token: string): Promise<Response | null> {
  try {
    return await fetch(`${apiUrl()}/users/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(ACCOUNT_TIMEOUT_MS)
    });
  } catch (error) {
    console.error('[updates] the API is not reachable', error);
    return null;
  }
}

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return detailResponse(401, 'Not authenticated');

  const response = await readAccount(token);
  if (!response || response.status >= 500) {
    return detailResponse(502, 'The Aptum API is not reachable');
  }
  if (response.status === 401) return detailResponse(401, 'Not authenticated');
  const account = accountSchema.safeParse(await response.json().catch(() => null));
  if (!response.ok || !account.success || account.data.role !== 'admin') {
    return detailResponse(403, 'Only administrators can look for updates');
  }

  const latest = updateCheckEnabled() ? await latestVersion() : null;
  const installed = process.env.NEXT_PUBLIC_APP_VERSION ?? '';
  const available = latest !== null && isNewerVersion(latest, installed) ? latest : null;
  return NextResponse.json({ available }, { headers: NO_STORE });
}
