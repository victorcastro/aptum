import { beforeEach, describe, expect, it, vi } from 'vitest';

import { stubServerEnv, TEST_API_URL } from '@/test/server-env';
import { json, stubFetch } from '@/test/utils';

const jar = vi.hoisted(() => ({
  get: vi.fn<(name: string) => { value: string } | undefined>(),
  set: vi.fn(),
  delete: vi.fn()
}));
vi.mock('next/headers', () => ({ cookies: async () => jar }));

const { DELETE, POST } = await import('./route');

const LOGIN = `POST ${TEST_API_URL}/auth/login`;
const LOGOUT = `POST ${TEST_API_URL}/auth/logout`;
const credentials = { email: 'jane@example.com', password: 'correct horse battery' };

const request = (method: string, body?: unknown, site = 'same-origin', proto = 'http') =>
  new Request('http://localhost/api/auth/session', {
    method,
    headers: { 'sec-fetch-site': site, 'x-forwarded-proto': proto },
    body: body === undefined ? undefined : JSON.stringify(body)
  });

const session = (seconds: number) =>
  json({
    token: 'secret-token',
    expires_at: new Date(Date.now() + seconds * 1000).toISOString(),
    user: { id: 7, email: 'jane@example.com', must_change_password: true, role: 'user' }
  });

beforeEach(() => {
  stubServerEnv();
  jar.get.mockReset();
  jar.set.mockReset();
  jar.delete.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('sign in', () => {
  it('keeps the token in an httpOnly cookie and out of the answer', async () => {
    stubFetch({ [LOGIN]: () => session(3600) });

    const response = await POST(request('POST', credentials));

    const text = await response.text();
    expect(JSON.parse(text)).toEqual({
      id: 7,
      email: 'jane@example.com',
      must_change_password: true
    });
    expect(text).not.toContain('secret-token');
    const [name, value, options] = jar.set.mock.calls[0];
    expect([name, value]).toEqual(['aptum_session', 'secret-token']);
    expect(options).toMatchObject({ httpOnly: true, secure: true, sameSite: 'lax', path: '/' });
    expect(options.maxAge).toBeGreaterThan(3500);
    expect(options.maxAge).toBeLessThanOrEqual(3600);
  });

  it('sets a cookie that works over plain http when APP_URL says so', async () => {
    stubServerEnv({ appUrl: 'http://192.168.1.10:3000' });
    stubFetch({ [LOGIN]: () => session(3600) });
    await POST(request('POST', credentials));
    expect(jar.set.mock.calls[0][2]).toMatchObject({ secure: false });
  });

  it.each([
    ['https', true],
    ['http', false]
  ])('without APP_URL, a request over %s sets secure: %s', async (proto, secure) => {
    stubServerEnv({ appUrl: '' });
    stubFetch({ [LOGIN]: () => session(3600) });
    await POST(request('POST', credentials, 'same-origin', proto));
    expect(jar.set.mock.calls[0][2]).toMatchObject({ secure });
  });

  it.each([
    [401, 'Invalid email or password'],
    [403, 'Inactive user']
  ])('passes the %s answer on without a cookie', async (status, detail) => {
    stubFetch({ [LOGIN]: () => json({ detail }, status) });
    const response = await POST(request('POST', credentials));
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ detail });
    expect(jar.set).not.toHaveBeenCalled();
  });

  it('passes Retry-After on', async () => {
    stubFetch({
      [LOGIN]: () =>
        new Response('{"detail":"Too many attempts"}', {
          status: 429,
          headers: { 'retry-after': '90' }
        })
    });
    const response = await POST(request('POST', credentials));
    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('90');
  });

  it.each(['Setup required', 'Database unavailable'])('passes 503 %s on', async (detail) => {
    stubFetch({ [LOGIN]: () => json({ detail }, 503) });
    const response = await POST(request('POST', credentials));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ detail });
  });

  it('hides API faults', async () => {
    stubFetch({ [LOGIN]: () => json({ detail: 'Traceback' }, 500) });
    const response = await POST(request('POST', credentials));
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain('Traceback');
  });

  it('refuses cross-origin requests', async () => {
    const fetchMock = stubFetch({});
    expect((await POST(request('POST', credentials, 'cross-site'))).status).toBe(403);
    expect((await DELETE(request('DELETE', undefined, 'cross-site'))).status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(jar.delete).not.toHaveBeenCalled();
  });
});

describe('sign out', () => {
  it('revokes the session in the API and clears the cookie', async () => {
    jar.get.mockReturnValue({ value: 'secret-token' });
    const fetchMock = stubFetch({ [LOGOUT]: () => new Response(null, { status: 204 }) });

    expect((await DELETE(request('DELETE'))).status).toBe(204);

    const headers = new Headers(fetchMock.mock.calls[0][1]?.headers);
    expect(headers.get('authorization')).toBe('Bearer secret-token');
    expect(jar.delete).toHaveBeenCalledWith('aptum_session');
  });

  it('clears the cookie even when the API is down', async () => {
    jar.get.mockReturnValue({ value: 'secret-token' });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    expect((await DELETE(request('DELETE'))).status).toBe(204);
    expect(jar.delete).toHaveBeenCalledWith('aptum_session');
  });
});
