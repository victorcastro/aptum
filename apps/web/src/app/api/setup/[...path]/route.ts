import { NextResponse, type NextRequest } from 'next/server';

import { SESSION_COOKIE } from '@/lib/auth/constants';
import { isSameOriginRequest } from '@/lib/auth/same-origin';
import { SETUP_CODE_HEADER } from '@/features/setup/lib/constants';
import { NO_STORE, detailResponse, retryAfterHeader } from '@/lib/server/api-response';
import { apiUrl } from '@/lib/server/runtime-config';
import { resetSetupStateCache } from '@/lib/server/setup-state';

type RouteContext = { params: Promise<{ path: string[] }> };

const ALLOWED = new Set([
  'GET status',
  'POST verify-code',
  'POST database/test',
  'POST database',
  'POST install'
]);

async function forward(request: NextRequest, context: RouteContext) {
  const endpoint = (await context.params).path.join('/');
  if (!ALLOWED.has(`${request.method} ${endpoint}`)) return detailResponse(404, 'Not Found');
  if (!isSameOriginRequest(request)) {
    console.error(`[setup] cross-origin ${request.method} refused`);
    return detailResponse(403, 'This request is not allowed');
  }

  const headers = new Headers({ Accept: 'application/json' });
  const code = request.headers.get(SETUP_CODE_HEADER);
  if (code) headers.set(SETUP_CODE_HEADER, code);
  const body = request.method === 'POST' ? await request.text() : '';
  if (body) headers.set('Content-Type', 'application/json');

  let apiResponse: Response;
  try {
    apiResponse = await fetch(`${apiUrl()}/setup/${endpoint}`, {
      method: request.method,
      headers,
      body: body || undefined,
      cache: 'no-store'
    });
  } catch (error) {
    console.error(`[setup] ${endpoint} is not reachable`, error);
    return detailResponse(502, 'The Aptum API is not reachable');
  }
  if (apiResponse.status >= 500) {
    console.error(`[setup] ${endpoint} responded ${apiResponse.status}`);
  }
  if (request.method === 'POST') resetSetupStateCache();

  const responseHeaders = new Headers({ ...NO_STORE, ...retryAfterHeader(apiResponse) });
  const contentType = apiResponse.headers.get('content-type');
  if (contentType) responseHeaders.set('Content-Type', contentType);
  const response = new NextResponse(apiResponse.body, {
    status: apiResponse.status,
    headers: responseHeaders
  });
  if (endpoint === 'install' && apiResponse.ok) response.cookies.delete(SESSION_COOKIE);
  return response;
}

export { forward as GET, forward as POST };
