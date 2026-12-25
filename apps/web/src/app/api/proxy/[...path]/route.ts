import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';

import { ACCOUNT_HEADER, SESSION_COOKIE } from '@/lib/auth/constants';
import { isCrossSiteWrite } from '@/lib/auth/same-origin';
import { PROFILE_HEADER } from '@/lib/profile/constants';
import { NO_STORE } from '@/lib/server/api-response';
import { apiUrl } from '@/lib/server/runtime-config';

type RouteContext = { params: Promise<{ path: string[] }> };

const FORWARDED_REQUEST_HEADERS = [
  'accept',
  'content-type',
  ACCOUNT_HEADER.toLowerCase(),
  PROFILE_HEADER.toLowerCase()
];
const FORWARDED_RESPONSE_HEADERS = [
  'content-type',
  'content-disposition',
  'content-length',
  'retry-after'
];
const SERVER_ONLY_PREFIXES = new Set(['auth', 'setup']);

function isForwardable(path: string[]): boolean {
  const unsafe = path.some(
    (segment) => segment === '' || segment === '.' || segment === '..' || /[/\\]/.test(segment)
  );
  return !unsafe && !SERVER_ONLY_PREFIXES.has(path[0]);
}

async function forward(request: NextRequest, context: RouteContext) {
  if (isCrossSiteWrite(request)) {
    console.error(`[proxy] cross-origin ${request.method} refused`);
    return NextResponse.json({ detail: 'This request is not allowed' }, { status: 403 });
  }
  const { path } = await context.params;
  if (!isForwardable(path)) return NextResponse.json({ detail: 'Not Found' }, { status: 404 });
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ detail: 'Not authenticated' }, { status: 401 });
  }

  const trailingSlash = request.nextUrl.pathname.endsWith('/') ? '/' : '';
  const target = `${apiUrl()}/${path.map(encodeURIComponent).join('/')}${trailingSlash}${request.nextUrl.search}`;

  const headers = new Headers({ Authorization: `Bearer ${token}` });
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  let apiResponse: Response;
  try {
    apiResponse = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      cache: 'no-store'
    });
  } catch (error) {
    console.error('[proxy] %s %s is not reachable', request.method, target, error);
    return NextResponse.json({ detail: 'The Aptum API is not reachable' }, { status: 502 });
  }
  if (apiResponse.status >= 500) {
    const text = await apiResponse
      .clone()
      .text()
      .catch(() => '');
    console.error(
      `[proxy] ${request.method} ${target} responded ${apiResponse.status}: ${text.slice(0, 300)}`
    );
  }

  const responseHeaders = new Headers(NO_STORE);
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = apiResponse.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  const response = new NextResponse(apiResponse.body, {
    status: apiResponse.status,
    headers: responseHeaders
  });
  if (apiResponse.status === 401) response.cookies.delete(SESSION_COOKIE);
  return response;
}

export { forward as GET, forward as POST, forward as PATCH, forward as PUT, forward as DELETE };
