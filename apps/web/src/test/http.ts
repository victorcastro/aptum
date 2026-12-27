import { vi } from 'vitest';

type Route = (init: RequestInit | undefined) => Response | Promise<Response>;

export type Routes = Record<string, Route>;

export type FetchMock = ReturnType<typeof stubFetch>;

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  });
}

export function stubFetch(routes: Routes) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const key = `${init?.method ?? 'GET'} ${url}`;
    const route = routes[key];
    if (!route) throw new Error(`Unexpected request: ${key}`);
    return route(init);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

export const readBody = (init: RequestInit | undefined) => JSON.parse(String(init?.body));

export const requestsOf = (fetchMock: FetchMock, method: string) =>
  fetchMock.mock.calls.filter(([, init]) => (init?.method ?? 'GET') === method);

export function sentBody(fetchMock: FetchMock, method: string, index = 0) {
  const request = requestsOf(fetchMock, method)[index];
  return request && readBody(request[1]);
}
