import { NextResponse, type NextRequest } from 'next/server';

import {
  CHANGE_PASSWORD_PATH,
  DASHBOARD_PATH,
  FORGOT_PASSWORD_PATH,
  HOME_PATH,
  LOGIN_PATH,
  SESSION_COOKIE,
  SETUP_PATH,
  UNAVAILABLE_PATH,
  safeNextPath,
  unavailablePath
} from '@/lib/auth/constants';
import { contentSecurityPolicy } from '@/lib/security-headers';
import { analyticsId, isHttpsRequest } from '@/lib/server/runtime-config';
import { readInstallationState } from '@/lib/server/setup-state';

const PUBLIC_FILE = /\.[^/]+$/;

function isUnder(pathname: string, path: string): boolean {
  return pathname === path || pathname.startsWith(`${path}/`);
}

function redirectTo(request: NextRequest, path: string) {
  return NextResponse.redirect(new URL(path, request.url));
}

function sessionResponse(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = request.cookies.has(SESSION_COOKIE);

  if (!hasSession && isUnder(pathname, DASHBOARD_PATH)) {
    return redirectTo(request, `${LOGIN_PATH}?next=${encodeURIComponent(`${pathname}${search}`)}`);
  }
  if (!hasSession && pathname === CHANGE_PASSWORD_PATH) return redirectTo(request, LOGIN_PATH);
  if (hasSession && (pathname === LOGIN_PATH || pathname === FORGOT_PASSWORD_PATH)) {
    return redirectTo(request, HOME_PATH);
  }
  return NextResponse.next();
}

async function route(request: NextRequest) {
  const { pathname, search, searchParams } = request.nextUrl;
  if (PUBLIC_FILE.test(pathname)) return NextResponse.next();

  const onSetup = isUnder(pathname, SETUP_PATH);
  const onUnavailable = pathname === UNAVAILABLE_PATH;
  const state = await readInstallationState({ fresh: onSetup || onUnavailable });

  if (state === 'unavailable') {
    return onUnavailable
      ? NextResponse.next()
      : redirectTo(request, unavailablePath(`${pathname}${search}`));
  }
  if (onUnavailable) return redirectTo(request, safeNextPath(searchParams.get('next')));
  if (state === 'pending') {
    return onSetup ? NextResponse.next() : redirectTo(request, SETUP_PATH);
  }
  return onSetup ? redirectTo(request, LOGIN_PATH) : sessionResponse(request);
}

export default async function proxy(request: NextRequest) {
  const response = await route(request);
  response.headers.set(
    'Content-Security-Policy',
    contentSecurityPolicy({
      isDev: process.env.NODE_ENV === 'development',
      https: isHttpsRequest(request),
      analytics: analyticsId() !== ''
    })
  );
  return response;
}

export const config = {
  matcher: ['/((?!api/|_next/static|_next/image).*)']
};
