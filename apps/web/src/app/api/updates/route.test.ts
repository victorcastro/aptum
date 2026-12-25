import { beforeEach, expect, it, vi } from 'vitest';

import { resetLatestVersionCache, TAGS_URL } from '@/lib/server/latest-version';
import { adminFixture, moderatorFixture } from '@/test/fixtures';
import { stubServerEnv, TEST_API_URL } from '@/test/server-env';
import { json, stubFetch } from '@/test/utils';

const jar = vi.hoisted(() => ({ get: vi.fn<() => { value: string } | undefined>() }));
vi.mock('next/headers', () => ({ cookies: async () => jar }));

const { GET, POST } = await import('./route');

const ME = `GET ${TEST_API_URL}/users/me`;
const HUB = `GET ${TAGS_URL}`;
const tags = (...names: string[]) => json({ results: names.map((name) => ({ name })) });

const asAdmin = (hub: () => Response) => {
  const hubMock = vi.fn(hub);
  stubFetch({ [ME]: () => json(adminFixture), [HUB]: hubMock });
  return hubMock;
};
const check = (site = 'same-origin') =>
  POST(
    new Request('http://localhost/api/updates', {
      method: 'POST',
      headers: { 'sec-fetch-site': site }
    })
  );
const available = async () => (await (await GET()).json()).available;

beforeEach(() => {
  stubServerEnv();
  vi.stubEnv('NEXT_PUBLIC_APP_VERSION', '0.1.0');
  vi.stubEnv('UPDATE_CHECK', '');
  jar.get.mockReturnValue({ value: 'token' });
  resetLatestVersionCache();
  vi.useRealTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

it('announces the highest published version', async () => {
  asAdmin(() => tags('latest', '0.2.0', '0.10.0', '0.1.0'));
  expect(await available()).toBe('0.10.0');
});

it.each([[['latest', '0.1.0']], [['0.0.9']], [[]]])('announces nothing for %j', async (names) => {
  asAdmin(() => tags(...names));
  expect(await available()).toBeNull();
});

it('asks Docker Hub once an hour, even for requests at the same time', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const hub = asAdmin(() => tags('0.2.0'));
  await Promise.all([GET(), GET()]);
  await GET();
  expect(hub).toHaveBeenCalledTimes(1);
  vi.setSystemTime(Date.now() + 61 * 60 * 1000);
  await GET();
  expect(hub).toHaveBeenCalledTimes(2);
});

it.each([
  ['an error', () => json({}, 429)],
  ['an unexpected body', () => json({ message: 'x' })]
])('stays quiet after %s and waits an hour to ask again', async (_name, answer) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const hub = asAdmin(answer);
  expect(await available()).toBeNull();
  await GET();
  expect(hub).toHaveBeenCalledTimes(1);
  vi.setSystemTime(Date.now() + 61 * 60 * 1000);
  await GET();
  expect(hub).toHaveBeenCalledTimes(2);
});

it('never asks Docker Hub with UPDATE_CHECK=false', async () => {
  vi.stubEnv('UPDATE_CHECK', 'false');
  const hub = asAdmin(() => tags('0.2.0'));
  expect(await available()).toBeNull();
  expect(hub).not.toHaveBeenCalled();
});

it('answers only to administrators', async () => {
  const fetchMock = stubFetch({ [ME]: () => json(moderatorFixture) });
  expect((await GET()).status).toBe(403);
  expect(fetchMock).toHaveBeenCalledTimes(1);

  stubFetch({ [ME]: () => json({ detail: 'x' }, 401) });
  expect((await GET()).status).toBe(401);

  jar.get.mockReturnValue(undefined);
  expect((await GET()).status).toBe(401);
});

it('asks Docker Hub again when an administrator checks, and remembers the answer', async () => {
  let published = '0.1.0';
  const hub = asAdmin(() => tags(published));
  expect(await available()).toBeNull();
  published = '0.2.0';
  expect(await available()).toBeNull();
  expect(await (await check()).json()).toEqual({ available: '0.2.0' });
  expect(await available()).toBe('0.2.0');
  expect(hub).toHaveBeenCalledTimes(2);
});

it('says when a check fails and keeps the version it knew', async () => {
  let working = true;
  asAdmin(() => (working ? tags('0.2.0') : json({}, 429)));
  expect(await available()).toBe('0.2.0');
  working = false;
  expect((await check()).status).toBe(502);
  expect(await available()).toBe('0.2.0');
});

it('refuses a check with UPDATE_CHECK=false', async () => {
  vi.stubEnv('UPDATE_CHECK', 'false');
  const hub = asAdmin(() => tags('0.2.0'));
  expect((await check()).status).toBe(409);
  expect(hub).not.toHaveBeenCalled();
});

it('refuses a check from another site or from someone who is not an administrator', async () => {
  const hub = asAdmin(() => tags('0.2.0'));
  expect((await check('cross-site')).status).toBe(403);
  expect(hub).not.toHaveBeenCalled();

  stubFetch({ [ME]: () => json(moderatorFixture) });
  expect((await check()).status).toBe(403);
});
