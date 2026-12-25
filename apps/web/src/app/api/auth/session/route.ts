import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import * as z from 'zod';

import { DATABASE_UNAVAILABLE_DETAIL, SETUP_REQUIRED_DETAIL, detailOf } from '@/lib/api/details';
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from '@/lib/auth/constants';
import { isSameOriginRequest } from '@/lib/auth/same-origin';
import { NO_STORE, detailResponse, retryAfterHeader } from '@/lib/server/api-response';
import { apiUrl, isHttpsRequest } from '@/lib/server/runtime-config';

const credentialsSchema = z.object({ email: z.string().min(1), password: z.string().min(1) });
const loginSchema = z.object({
  token: z.string().min(1),
  expires_at: z.string(),
  user: z.object({ id: z.number().int(), email: z.string(), must_change_password: z.boolean() })
});
const GATE_DETAILS = new Set([SETUP_REQUIRED_DETAIL, DATABASE_UNAVAILABLE_DETAIL]);

const UNAVAILABLE = 'Sign-in is temporarily unavailable. Try again later.';
const FORBIDDEN = 'This request is not allowed.';

function cookieMaxAge(expiresAt: string): number {
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(expiresAt);
  const seconds = Math.floor(
    (Date.parse(hasZone ? expiresAt : `${expiresAt}Z`) - Date.now()) / 1000
  );
  if (!Number.isFinite(seconds) || seconds <= 0) return SESSION_MAX_AGE_SECONDS;
  return Math.min(seconds, SESSION_MAX_AGE_SECONDS);
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    console.error('[auth/session] cross-origin POST refused');
    return detailResponse(403, FORBIDDEN);
  }
  const credentials = credentialsSchema.safeParse(await request.json().catch(() => null));
  if (!credentials.success) return detailResponse(400, 'Enter your email and password.');

  let apiResponse: Response;
  try {
    apiResponse = await fetch(`${apiUrl()}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials.data),
      cache: 'no-store'
    });
  } catch (error) {
    console.error('[auth/session] the API is not reachable', error);
    return detailResponse(502, UNAVAILABLE);
  }

  const body: unknown = await apiResponse.json().catch(() => null);
  if (!apiResponse.ok) {
    const gate = detailOf(body);
    if (apiResponse.status === 503 && gate !== null && GATE_DETAILS.has(gate)) {
      return detailResponse(503, gate);
    }
    if (apiResponse.status >= 500) {
      console.error(`[auth/session] /auth/login responded ${apiResponse.status}`);
      return detailResponse(502, UNAVAILABLE);
    }
    const detail = gate ?? 'Check your email and password.';
    return detailResponse(apiResponse.status, detail, retryAfterHeader(apiResponse));
  }

  const login = loginSchema.safeParse(body);
  if (!login.success) {
    console.error('[auth/session] /auth/login returned an unexpected body');
    return detailResponse(502, UNAVAILABLE);
  }

  const { token, expires_at: expiresAt, user } = login.data;
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isHttpsRequest(request),
    sameSite: 'lax',
    path: '/',
    maxAge: cookieMaxAge(expiresAt)
  });
  return NextResponse.json(
    { id: user.id, email: user.email, must_change_password: user.must_change_password },
    { headers: NO_STORE }
  );
}

async function revokeSession(token: string): Promise<void> {
  try {
    const response = await fetch(`${apiUrl()}/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store'
    });
    if (!response.ok && response.status !== 401) {
      console.error(`[auth/session] /auth/logout responded ${response.status}`);
    }
  } catch (error) {
    console.error('[auth/session] could not revoke the session', error);
  }
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) {
    console.error('[auth/session] cross-origin DELETE refused');
    return detailResponse(403, FORBIDDEN);
  }
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) await revokeSession(token);
  cookieStore.delete(SESSION_COOKIE);
  return new NextResponse(null, { status: 204, headers: NO_STORE });
}
