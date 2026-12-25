import { renderHook } from '@testing-library/react';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { reloadForProfileChange } from '@/features/auth/lib/session-client';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { cvPath } from '@/lib/profile/paths';
import { bindProfile, getBoundProfile, resetProfileBinding } from '@/lib/profile/profile-binding';
import { json, stubFetch } from '@/test/utils';
import { ApiError, PROFILE_GONE_MESSAGE, apiFetch } from './fetcher';
import { cvId } from '@/test/fixtures';

const profileHeader = (init: RequestInit | undefined) =>
  new Headers(init?.headers).get('X-Aptum-Profile');
const echo = (init: RequestInit | undefined) => json({ header: profileHeader(init) });
const notFound = () => json({ detail: 'CV not found' }, 404);

describe('apiFetch profile binding', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    resetProfileBinding();
    vi.mocked(reloadForProfileChange).mockClear();
  });

  it.each([
    ['/profile/me', cvId(4)],
    ['/profile/me/skills/grouped', cvId(4)],
    ['/cv/export?template=basic', cvId(4)],
    ['/matching', cvId(4)],
    ['/profiles', null],
    ['/users/me', null],
    ['/skills', null]
  ])('GET %s sends the profile header %s', async (url, header) => {
    bindProfile(cvId(4));
    stubFetch({ [`GET /api/proxy${url}`]: echo });

    expect(await apiFetch(url)).toEqual({ header });
  });

  it('pins the default profile that /profile/me answers with', async () => {
    stubFetch({ 'GET /api/proxy/profile/me': () => json({ id: cvId(12) }) });

    await apiFetch('/profile/me');

    expect(getBoundProfile()).toBe(cvId(12));
    expect(window.sessionStorage.getItem('aptum_profile')).toBe(cvId(12));
  });

  it('resolves the profile before the first write of the tab', async () => {
    stubFetch({
      'GET /api/proxy/profile/me': () => json({ id: cvId(12) }),
      'POST /api/proxy/profile/me/skills': echo
    });

    expect(await apiFetch('/profile/me/skills', { method: 'POST' })).toEqual({ header: cvId(12) });
  });

  it.each([
    ['fails', () => json({ detail: 'boom' }, 500)],
    ['has no id', () => json({})]
  ])('does not send the first write when the profile answer %s', async (_label, answer) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fetchMock = stubFetch({
      'GET /api/proxy/profile/me': answer,
      'POST /api/proxy/profile/me/skills': echo
    });

    await expect(apiFetch('/profile/me/skills', { method: 'POST' })).rejects.toBeInstanceOf(
      ApiError
    );
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('does not send the first write when the session has ended', async () => {
    const fetchMock = stubFetch({
      'GET /api/proxy/profile/me': () => json({ detail: 'Invalid token' }, 401),
      'POST /api/proxy/profile/me/skills': echo
    });

    await expect(apiFetch('/profile/me/skills', { method: 'POST' })).rejects.toMatchObject({
      status: 401
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('does not pin a late answer once the choice was cleared', async () => {
    stubFetch({
      'GET /api/proxy/profile/me': () => {
        resetProfileBinding();
        return json({ id: cvId(12) });
      }
    });

    await apiFetch('/profile/me');

    expect(getBoundProfile()).toBeNull();
  });

  it('goes back to the default profile when the current one is gone', async () => {
    bindProfile(cvId(4));
    stubFetch({ 'PATCH /api/proxy/profile/me': notFound });

    await expect(apiFetch('/profile/me', { method: 'PATCH' })).rejects.toEqual(
      expect.objectContaining({ status: 404, message: PROFILE_GONE_MESSAGE })
    );
    expect(reloadForProfileChange).toHaveBeenCalledWith(
      null,
      expect.stringContaining(PROFILE_GONE_MESSAGE)
    );
  });

  it('keeps the page while it has unsaved changes', async () => {
    const warning = vi.spyOn(toast, 'warning');
    const { unmount } = renderHook(() => useUnsavedChanges(true));
    bindProfile(cvId(4));
    stubFetch({ 'GET /api/proxy/profile/me': notFound });

    await expect(apiFetch('/profile/me')).rejects.toMatchObject({ status: 404 });
    expect(reloadForProfileChange).not.toHaveBeenCalled();
    expect(warning).toHaveBeenCalledWith(
      PROFILE_GONE_MESSAGE,
      expect.objectContaining({ duration: Infinity })
    );
    unmount();
  });

  it('reads a named profile without moving the tab to it', async () => {
    stubFetch({
      'GET /api/proxy/profile/me': (init) => json({ id: cvId(9), header: profileHeader(init) })
    });
    const options = { headers: { 'X-Aptum-Profile': cvId(9) } };

    expect(await apiFetch('/profile/me', options)).toEqual({ id: cvId(9), header: cvId(9) });
    expect(getBoundProfile()).toBeNull();

    bindProfile(cvId(4));
    expect(await apiFetch('/profile/me', options)).toEqual({ id: cvId(9), header: cvId(9) });
    stubFetch({ 'GET /api/proxy/profile/me': notFound });
    await expect(apiFetch('/profile/me', options)).rejects.toMatchObject({ status: 404 });
    expect(getBoundProfile()).toBe(cvId(4));
    expect(reloadForProfileChange).not.toHaveBeenCalled();
  });

  it('ignores a late 404 of a profile the tab already left', async () => {
    bindProfile(cvId(4));
    stubFetch({
      'GET /api/proxy/cv/templates': () => {
        bindProfile(cvId(5));
        return notFound();
      }
    });

    await expect(apiFetch('/cv/templates')).rejects.toMatchObject({ status: 404 });
    expect(reloadForProfileChange).not.toHaveBeenCalled();
  });

  it('never reloads in a loop without a chosen profile, nor for other 404s', async () => {
    stubFetch({
      'GET /api/proxy/profile/me': notFound,
      'GET /api/proxy/cv/templates': () => json({ detail: 'Template not found' }, 404)
    });

    await expect(apiFetch('/profile/me')).rejects.toMatchObject({ status: 404 });
    bindProfile(cvId(4));
    await expect(apiFetch('/cv/templates')).rejects.toMatchObject({
      message: 'Template not found'
    });
    expect(reloadForProfileChange).not.toHaveBeenCalled();
  });
});

describe('profile binding storage', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('opens the CV of the address before the one of the tab', async () => {
    window.sessionStorage.setItem('aptum_profile', cvId(9));
    window.history.replaceState(null, '', cvPath(cvId(3)));
    vi.resetModules();
    const fresh = await import('@/lib/profile/profile-binding');

    expect(fresh.getBoundProfile()).toBe(cvId(3));
    expect(window.sessionStorage.getItem('aptum_profile')).toBe(cvId(3));
  });

  it.each([
    [cvId(9), cvId(9)],
    ['9', null],
    ['abc', null],
    ['-3', null]
  ])('reads %s from a reloaded tab as %s', async (raw, expected) => {
    window.sessionStorage.setItem('aptum_profile', raw);
    vi.resetModules();
    const fresh = await import('@/lib/profile/profile-binding');

    expect(fresh.getBoundProfile()).toBe(expected);
  });
});
