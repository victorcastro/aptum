import { beforeEach, describe, expect, it, vi } from 'vitest';

import { reloadForAccountChange } from '@/features/auth/lib/session-client';
import { bindAccount, getBoundAccount, resetAccountBinding } from '@/lib/auth/account-binding';
import { json, stubFetch } from '@/test/utils';
import { ACCOUNT_CHANGED_MESSAGE, apiFetch } from './fetcher';

function accountHeader(init: RequestInit | undefined): string | null {
  return new Headers(init?.headers).get('X-Aptum-Account');
}

describe('apiFetch account binding', () => {
  beforeEach(() => {
    resetAccountBinding();
    vi.mocked(reloadForAccountChange).mockClear();
  });

  it('binds the tab to the account returned by /users/me', async () => {
    stubFetch({ 'GET /api/proxy/users/me': () => json({ id: 7, email: 'a@example.com' }) });

    await apiFetch('/users/me');

    expect(getBoundAccount()).toBe(7);
  });

  it('sends the bound account on every request', async () => {
    bindAccount(7);
    const seen: (string | null)[] = [];
    stubFetch({
      'GET /api/proxy/profile/me': (init) => {
        seen.push(accountHeader(init));
        return json({});
      },
      'PATCH /api/proxy/profile/me': (init) => {
        seen.push(accountHeader(init));
        return json({});
      }
    });

    await apiFetch('/profile/me');
    await apiFetch('/profile/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' }
    });

    expect(seen).toEqual(['7', '7']);
  });

  it('resolves the account before the first write of the tab', async () => {
    const fetchMock = stubFetch({
      'GET /api/proxy/users/me': () => json({ id: 9, email: 'b@example.com' }),
      'POST /api/proxy/profile/me/skills': (init) => json({ header: accountHeader(init) })
    });

    const body = await apiFetch<{ header: string }>('/profile/me/skills', { method: 'POST' });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(body.header).toBe('9');
  });

  it('reloads instead of acting on another account', async () => {
    bindAccount(7);
    stubFetch({
      'DELETE /api/proxy/profile/me/skills/1': () => json({ detail: 'Account mismatch' }, 409)
    });

    await expect(apiFetch('/profile/me/skills/1', { method: 'DELETE' })).rejects.toEqual(
      expect.objectContaining({ status: 409, message: ACCOUNT_CHANGED_MESSAGE })
    );
    expect(reloadForAccountChange).toHaveBeenCalledOnce();
  });

  it('keeps an ordinary conflict as a normal error', async () => {
    bindAccount(7);
    stubFetch({
      'POST /api/proxy/skill-categories': () => json({ detail: 'Name already used' }, 409)
    });

    await expect(apiFetch('/skill-categories', { method: 'POST' })).rejects.toEqual(
      expect.objectContaining({ status: 409, message: 'Name already used' })
    );
    expect(reloadForAccountChange).not.toHaveBeenCalled();
  });

  it('never rebinds a tab to a different account', async () => {
    bindAccount(7);
    stubFetch({ 'GET /api/proxy/users/me': () => json({ id: 8, email: 'c@example.com' }) });

    await apiFetch('/users/me');

    expect(getBoundAccount()).toBe(7);
  });
});
