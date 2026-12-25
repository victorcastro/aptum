import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resetSetupStateCache } from '@/lib/server/setup-state';
import { stubServerEnv, TEST_API_URL } from '@/test/server-env';
import { json, stubFetch } from '@/test/utils';
import proxy from './proxy';

const status = (state: string) => () =>
  json({
    state,
    database_from_env: false,
    bundled_database_available: true,
    version: state === 'installed' ? null : '0.1.0'
  });

const stubState = (state: string) =>
  stubFetch({ [`GET ${TEST_API_URL}/setup/status`]: status(state) });

function visit(path: string, { signedIn = false, proto = 'http' } = {}) {
  return proxy(
    new NextRequest(`http://localhost:3000${path}`, {
      headers: {
        'x-forwarded-proto': proto,
        ...(signedIn && { cookie: 'aptum_session=token' })
      }
    })
  );
}

const destination = async (path: string, options?: { signedIn?: boolean }) =>
  (await visit(path, options)).headers.get('location')?.replace('http://localhost:3000', '') ??
  null;

const policy = async (proto?: string) =>
  (await visit('/login', { proto })).headers.get('content-security-policy');

beforeEach(() => {
  stubServerEnv();
  resetSetupStateCache();
});

describe('proxy once installed', () => {
  beforeEach(() => void stubState('installed'));

  it('sends a signed-in user away from the login pages', async () => {
    expect(await destination('/login', { signedIn: true })).toBe('/dashboard/cv');
    expect(await destination('/forgot-password', { signedIn: true })).toBe('/dashboard/cv');
  });

  it('sends a visitor to login with the way back', async () => {
    expect(await destination('/dashboard/settings?format=word')).toBe(
      '/login?next=%2Fdashboard%2Fsettings%3Fformat%3Dword'
    );
  });

  it('asks for a session on the password screen', async () => {
    expect(await destination('/change-password')).toBe('/login');
    expect(await destination('/change-password', { signedIn: true })).toBeNull();
  });

  it('sends the installer to login', async () => {
    expect(await destination('/setup')).toBe('/login');
  });

  it('remembers that it is installed, but checks again on the installer', async () => {
    const fetchMock = stubState('installed');
    await visit('/login');
    await visit('/login');
    expect(fetchMock).toHaveBeenCalledOnce();
    await visit('/setup');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('proxy before the installation', () => {
  it.each(['database_required', 'setup_required'])(
    'sends every page to setup in %s',
    async (state) => {
      stubState(state);
      for (const path of ['/', '/login', '/forgot-password', '/dashboard/cv', '/nowhere']) {
        expect(await destination(path)).toBe('/setup');
        expect(await destination(path, { signedIn: true })).toBe('/setup');
      }
      expect(await destination('/setup')).toBeNull();
    }
  );

  it('serves public files without asking the API', async () => {
    const fetchMock = stubState('setup_required');
    expect(await destination('/robots.txt')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('proxy when the installation cannot be checked', () => {
  const failures: [string, () => Response][] = [
    ['the database is down', () => json({ detail: 'Database unavailable' }, 503)],
    ['the API answers something else', () => json({ detail: 'Not Found' }, 404)],
    [
      'the API is down',
      () => {
        throw new TypeError('fetch failed');
      }
    ]
  ];

  it.each(failures)('shows the error page, never the installer: %s', async (_label, answer) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    stubFetch({ [`GET ${TEST_API_URL}/setup/status`]: answer });
    expect(await destination('/login')).toBe('/unavailable?next=%2Flogin');
    expect(await destination('/setup')).toBe('/unavailable?next=%2Fsetup');
    expect(await destination('/dashboard/settings?format=word', { signedIn: true })).toBe(
      '/unavailable?next=%2Fdashboard%2Fsettings%3Fformat%3Dword'
    );
    expect(await destination('/unavailable?next=%2Flogin')).toBeNull();
  });

  it('returns to the page once the API answers again', async () => {
    const fetchMock = stubState('installed');
    await visit('/login');
    expect(await destination('/unavailable?next=%2Fdashboard%2Fcv')).toBe('/dashboard/cv');
    expect(await destination('/unavailable?next=%2F%2Fevil.example')).toBe('/dashboard/cv');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

it('follows APP_URL in the content security policy', async () => {
  stubState('installed');
  expect(await policy()).toContain('upgrade-insecure-requests');
  stubServerEnv({ appUrl: 'http://192.168.1.10:3000' });
  expect(await policy('https')).not.toContain('upgrade-insecure-requests');
});

it('follows the protocol of each request without APP_URL', async () => {
  stubServerEnv({ appUrl: '' });
  stubState('installed');
  expect(await policy('https')).toContain('upgrade-insecure-requests');
  expect(await policy('http')).not.toContain('upgrade-insecure-requests');
});
