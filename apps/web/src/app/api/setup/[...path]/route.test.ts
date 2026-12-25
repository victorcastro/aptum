import { NextRequest } from 'next/server';
import { beforeEach, expect, it, vi } from 'vitest';

import { stubServerEnv, TEST_API_URL } from '@/test/server-env';
import { json, stubFetch } from '@/test/utils';
import { GET, POST } from './route';

function call(method: 'GET' | 'POST', path: string[], init: { site?: string; body?: string } = {}) {
  const request = new NextRequest(`http://localhost/api/setup/${path.join('/')}`, {
    method,
    headers: {
      'sec-fetch-site': init.site ?? 'same-origin',
      'X-Aptum-Setup-Code': 'ABCD',
      'X-Other': 'x',
      cookie: 'aptum_session=token'
    },
    body: init.body
  });
  return (method === 'GET' ? GET : POST)(request, { params: Promise.resolve({ path }) });
}

beforeEach(() => {
  stubServerEnv();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

it('forwards the setup code and the body, and nothing else', async () => {
  const body = '{"mode":"bundled"}';
  const fetchMock = stubFetch({
    [`POST ${TEST_API_URL}/setup/database/test`]: () => json({ ok: true })
  });

  const response = await call('POST', ['database', 'test'], { body });

  expect(response.status).toBe(200);
  const init = fetchMock.mock.calls[0][1];
  const headers = new Headers(init?.headers);
  expect(init?.body).toBe(body);
  expect(headers.get('x-aptum-setup-code')).toBe('ABCD');
  expect([...headers.keys()].toSorted()).toEqual(['accept', 'content-type', 'x-aptum-setup-code']);
});

it.each([
  ['POST', ['status']],
  ['GET', ['install']],
  ['GET', ['..', 'users', 'me']],
  ['POST', ['database', 'test', 'more']],
  ['POST', ['..', 'auth', 'login']]
] as const)('answers 404 to %s %j', async (method, path) => {
  const fetchMock = stubFetch({});
  expect((await call(method, [...path])).status).toBe(404);
  expect(fetchMock).not.toHaveBeenCalled();
});

it('refuses cross-origin requests', async () => {
  const fetchMock = stubFetch({});
  expect((await call('POST', ['install'], { site: 'cross-site' })).status).toBe(403);
  expect(fetchMock).not.toHaveBeenCalled();
});

it('keeps the error, the status and Retry-After', async () => {
  stubFetch({
    [`POST ${TEST_API_URL}/setup/verify-code`]: () =>
      new Response('{"detail":"Too many attempts"}', {
        status: 429,
        headers: { 'content-type': 'application/json', 'retry-after': '30' }
      })
  });
  const response = await call('POST', ['verify-code']);
  expect(response.status).toBe(429);
  expect(response.headers.get('retry-after')).toBe('30');
  expect(await response.json()).toEqual({ detail: 'Too many attempts' });
});

it('clears the session of an earlier installation once Aptum is installed', async () => {
  stubFetch({
    [`POST ${TEST_API_URL}/setup/install`]: () => json({ state: 'installed' }, 201)
  });
  const response = await call('POST', ['install'], { body: '{}' });
  expect(response.status).toBe(201);
  expect(response.cookies.get('aptum_session')).toMatchObject({ value: '', path: '/' });
  expect(response.headers.get('set-cookie')).toContain('Expires=Thu, 01 Jan 1970');
});

it.each([
  ['install', 409],
  ['database', 200]
])('keeps the session when %s answers %i', async (endpoint, status) => {
  stubFetch({
    [`POST ${TEST_API_URL}/setup/${endpoint}`]: () => json({}, status)
  });
  const response = await call('POST', [endpoint], { body: '{}' });
  expect(response.status).toBe(status);
  expect(response.headers.get('set-cookie')).toBeNull();
});
