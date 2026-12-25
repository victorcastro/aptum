import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  endSession,
  leaveForPasswordChange,
  leaveForSetup,
  leaveForUnavailable
} from '@/features/auth/lib/session-client';
import { json, stubFetch } from '@/test/utils';
import { ApiError, INACTIVE_USER_MESSAGE, apiFetch } from './fetcher';

describe('apiFetch', () => {
  beforeEach(() => vi.mocked(endSession).mockClear());

  it('signs a deactivated user out with a clear message', async () => {
    stubFetch({ 'GET /api/proxy/profile/me': () => json({ detail: 'Inactive user' }, 403) });

    const request = apiFetch('/profile/me');

    await expect(request).rejects.toEqual(
      expect.objectContaining({ status: 403, message: INACTIVE_USER_MESSAGE })
    );
    expect(endSession).toHaveBeenCalledWith('inactive');
  });

  it('keeps the session on a missing permission', async () => {
    stubFetch({
      'POST /api/proxy/companies/1/merge': () =>
        json({ detail: 'Missing permission: company:merge' }, 403)
    });

    await expect(apiFetch('/companies/1/merge', { method: 'POST' })).rejects.toBeInstanceOf(
      ApiError
    );
    expect(endSession).not.toHaveBeenCalled();
  });

  it('ends the session on a 401 without retrying', async () => {
    const fetchMock = stubFetch({
      'GET /api/proxy/users/me': () => json({ detail: 'Invalid token' }, 401)
    });

    await expect(apiFetch('/users/me')).rejects.toEqual(expect.objectContaining({ status: 401 }));
    expect(endSession).toHaveBeenCalledWith('expired');
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('leaves for the password screen while a change is required', async () => {
    stubFetch({
      'GET /api/proxy/skills': () => json({ detail: 'Password change required' }, 403)
    });

    await expect(apiFetch('/skills')).rejects.toMatchObject({ status: 403 });
    expect(leaveForPasswordChange).toHaveBeenCalledOnce();
    expect(endSession).not.toHaveBeenCalled();
  });

  it('leaves for the error page, not the installer, when the database is down', async () => {
    vi.mocked(leaveForSetup).mockClear();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    stubFetch({ 'GET /api/proxy/skills': () => json({ detail: 'Database unavailable' }, 503) });

    await expect(apiFetch('/skills')).rejects.toMatchObject({ status: 503 });
    expect(leaveForUnavailable).toHaveBeenCalledOnce();
    expect(leaveForSetup).not.toHaveBeenCalled();
  });

  it('leaves for the installer when the API is not installed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    stubFetch({ 'GET /api/proxy/skills': () => json({ detail: 'Setup required' }, 503) });

    await expect(apiFetch('/skills')).rejects.toMatchObject({ status: 503 });
    expect(leaveForSetup).toHaveBeenCalledOnce();
  });
});
