import { NextRequest } from 'next/server';
import { expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => ({ value: 'token' }) })
}));

const { GET, POST } = await import('./route');

it('forwards the account and CV headers, and no others', async () => {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response('{}'));
  vi.stubGlobal('fetch', fetchMock);

  await GET(
    new NextRequest('http://localhost/api/proxy/cvs/current', {
      headers: { 'X-Aptum-Account': '1', 'X-Aptum-CV': '4', 'X-Other': 'x' }
    }),
    { params: Promise.resolve({ path: ['cvs', 'current'] }) }
  );

  const headers = new Headers(fetchMock.mock.calls[0][1].headers);
  expect(headers.get('x-aptum-account')).toBe('1');
  expect(headers.get('x-aptum-cv')).toBe('4');
  expect(headers.get('x-other')).toBeNull();
});

it.each([
  [['auth', 'login']],
  [['setup', 'install']],
  [['auth/login']],
  [['users', '..', 'auth', 'login']],
  [['.', 'auth', 'login']]
])('never forwards %j, which only the server may call', async (path) => {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);

  const response = await GET(new NextRequest('http://localhost/api/proxy/x'), {
    params: Promise.resolve({ path })
  });

  expect(response.status).toBe(404);
  expect(fetchMock).not.toHaveBeenCalled();
});

it('keeps the browser from reusing the answer of another CV', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}'))
  );

  const response = await GET(new NextRequest('http://localhost/api/proxy/cvs/current'), {
    params: Promise.resolve({ path: ['cvs', 'current'] })
  });

  expect(response.headers.get('cache-control')).toBe('no-store');
});

it('forwards a multipart file with its boundary', async () => {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response('{}'));
  vi.stubGlobal('fetch', fetchMock);
  const contentType = 'multipart/form-data; boundary=example';
  const body = '--example\r\nContent-Disposition: form-data; name="file"\r\n\r\ncv\r\n--example--';

  await POST(
    new NextRequest('http://localhost/api/proxy/cvs/current/imports', {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body
    }),
    { params: Promise.resolve({ path: ['cvs', 'current', 'imports'] }) }
  );

  const [, init] = fetchMock.mock.calls[0];
  expect(new Headers(init.headers).get('content-type')).toBe(contentType);
  expect(new TextDecoder().decode(init.body as ArrayBuffer)).toBe(body);
});
