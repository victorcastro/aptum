import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import * as z from 'zod';

import { SESSION_COOKIE } from '@/lib/auth/constants';
import { isSameOriginRequest } from '@/lib/auth/same-origin';
import { NO_STORE, detailResponse } from '@/lib/server/api-response';
import { checkLatestVersion, latestVersion } from '@/lib/server/latest-version';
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

async function refuseUnlessAdmin(): Promise<NextResponse | null> {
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

  return null;
}

function availableResponse(latest: string | null) {
  const installed = process.env.NEXT_PUBLIC_APP_VERSION ?? '';
  const available = latest !== null && isNewerVersion(latest, installed) ? latest : null;
  return NextResponse.json({ available }, { headers: NO_STORE });
}

export async function GET() {
  const refusal = await refuseUnlessAdmin();
  if (refusal) return refusal;
  return availableResponse(updateCheckEnabled() ? await latestVersion() : null);
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    console.error('[updates] cross-origin POST refused');
    return detailResponse(403, 'This request is not allowed.');
  }
  const refusal = await refuseUnlessAdmin();
  if (refusal) return refusal;
  if (!updateCheckEnabled()) {
    return detailResponse(409, 'Looking for updates is turned off in this installation.');
  }
  try {
    return availableResponse(await checkLatestVersion());
  } catch (error) {
    console.warn('[updates] could not look for a new version', error);
    return detailResponse(502, 'Could not reach Docker Hub. Try again later.');
  }
}
