import { renderHook } from '@testing-library/react';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { reloadForCvChange } from '@/lib/auth/session-client';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { cvPath } from '@/lib/cvs/paths';
import { bindCv, getBoundCv, resetCvBinding } from '@/lib/cvs/cv-binding';
import { json, stubFetch } from '@/test/utils';
import { ApiError, CV_GONE_MESSAGE, apiFetch } from './fetcher';
import { cvId } from '@/test/fixtures';

const cvHeader = (init: RequestInit | undefined) => new Headers(init?.headers).get('X-Aptum-CV');
const echo = (init: RequestInit | undefined) => json({ header: cvHeader(init) });
const notFound = () => json({ detail: 'CV not found' }, 404);

describe('apiFetch CV binding', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    resetCvBinding();
    vi.mocked(reloadForCvChange).mockClear();
  });

  it.each([
    ['/cvs/current', cvId(4)],
    ['/cvs/current/skills/grouped', cvId(4)],
    ['/cvs/current/export?template=basic', cvId(4)],
    ['/cvs/current/export/markdown', cvId(4)],
    ['/cvs/current/export/templates', cvId(4)],
    ['/cvs', null],
    [`/cvs/${cvId(5)}`, null],
    [`/cvs/${cvId(5)}/default`, null],
    ['/users/me', null],
    ['/skills', null]
  ])('GET %s sends the CV header %s', async (url, header) => {
    bindCv(cvId(4));
    stubFetch({ [`GET /api/proxy${url}`]: echo });

    expect(await apiFetch(url)).toEqual({ header });
  });

  it('pins the default CV that /cvs/current answers with', async () => {
    stubFetch({ 'GET /api/proxy/cvs/current': () => json({ id: cvId(12) }) });

    await apiFetch('/cvs/current');

    expect(getBoundCv()).toBe(cvId(12));
    expect(window.sessionStorage.getItem('aptum_cv')).toBe(cvId(12));
  });

  it('resolves the CV before the first write of the tab', async () => {
    stubFetch({
      'GET /api/proxy/cvs/current': () => json({ id: cvId(12) }),
      'POST /api/proxy/cvs/current/skills': echo
    });

    expect(await apiFetch('/cvs/current/skills', { method: 'POST' })).toEqual({ header: cvId(12) });
  });

  it.each([
    ['fails', () => json({ detail: 'boom' }, 500)],
    ['has no id', () => json({})]
  ])('does not send the first write when the CV answer %s', async (_label, answer) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fetchMock = stubFetch({
      'GET /api/proxy/cvs/current': answer,
      'POST /api/proxy/cvs/current/skills': echo
    });

    await expect(apiFetch('/cvs/current/skills', { method: 'POST' })).rejects.toBeInstanceOf(
      ApiError
    );
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('does not send the first write when the session has ended', async () => {
    const fetchMock = stubFetch({
      'GET /api/proxy/cvs/current': () => json({ detail: 'Invalid token' }, 401),
      'POST /api/proxy/cvs/current/skills': echo
    });

    await expect(apiFetch('/cvs/current/skills', { method: 'POST' })).rejects.toMatchObject({
      status: 401
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('does not pin a late answer once the choice was cleared', async () => {
    stubFetch({
      'GET /api/proxy/cvs/current': () => {
        resetCvBinding();
        return json({ id: cvId(12) });
      }
    });

    await apiFetch('/cvs/current');

    expect(getBoundCv()).toBeNull();
  });

  it('goes back to the default CV when the current one is gone', async () => {
    bindCv(cvId(4));
    stubFetch({ 'PATCH /api/proxy/cvs/current': notFound });

    await expect(apiFetch('/cvs/current', { method: 'PATCH' })).rejects.toEqual(
      expect.objectContaining({ status: 404, message: CV_GONE_MESSAGE })
    );
    expect(reloadForCvChange).toHaveBeenCalledWith(null, expect.stringContaining(CV_GONE_MESSAGE));
  });

  it('keeps the page while it has unsaved changes', async () => {
    const warning = vi.spyOn(toast, 'warning');
    const { unmount } = renderHook(() => useUnsavedChanges(true));
    bindCv(cvId(4));
    stubFetch({ 'GET /api/proxy/cvs/current': notFound });

    await expect(apiFetch('/cvs/current')).rejects.toMatchObject({ status: 404 });
    expect(reloadForCvChange).not.toHaveBeenCalled();
    expect(warning).toHaveBeenCalledWith(
      CV_GONE_MESSAGE,
      expect.objectContaining({ duration: Infinity })
    );
    unmount();
  });

  it('reads a named CV without moving the tab to it', async () => {
    stubFetch({
      'GET /api/proxy/cvs/current': (init) => json({ id: cvId(9), header: cvHeader(init) })
    });
    const options = { headers: { 'X-Aptum-CV': cvId(9) } };

    expect(await apiFetch('/cvs/current', options)).toEqual({ id: cvId(9), header: cvId(9) });
    expect(getBoundCv()).toBeNull();

    bindCv(cvId(4));
    expect(await apiFetch('/cvs/current', options)).toEqual({ id: cvId(9), header: cvId(9) });
    stubFetch({ 'GET /api/proxy/cvs/current': notFound });
    await expect(apiFetch('/cvs/current', options)).rejects.toMatchObject({ status: 404 });
    expect(getBoundCv()).toBe(cvId(4));
    expect(reloadForCvChange).not.toHaveBeenCalled();
  });

  it('ignores a late 404 of a CV the tab already left', async () => {
    bindCv(cvId(4));
    stubFetch({
      'GET /api/proxy/cvs/current/export/templates': () => {
        bindCv(cvId(5));
        return notFound();
      }
    });

    await expect(apiFetch('/cvs/current/export/templates')).rejects.toMatchObject({ status: 404 });
    expect(reloadForCvChange).not.toHaveBeenCalled();
  });

  it('never reloads in a loop without a chosen CV, nor for other 404s', async () => {
    stubFetch({
      'GET /api/proxy/cvs/current': notFound,
      'GET /api/proxy/cvs/current/export/templates': () =>
        json({ detail: 'Template not found' }, 404)
    });

    await expect(apiFetch('/cvs/current')).rejects.toMatchObject({ status: 404 });
    bindCv(cvId(4));
    await expect(apiFetch('/cvs/current/export/templates')).rejects.toMatchObject({
      message: 'Template not found'
    });
    expect(reloadForCvChange).not.toHaveBeenCalled();
  });
});

describe('CV binding storage', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('opens the CV of the address before the one of the tab', async () => {
    window.sessionStorage.setItem('aptum_cv', cvId(9));
    window.history.replaceState(null, '', cvPath(cvId(3)));
    vi.resetModules();
    const fresh = await import('@/lib/cvs/cv-binding');

    expect(fresh.getBoundCv()).toBe(cvId(3));
    expect(window.sessionStorage.getItem('aptum_cv')).toBe(cvId(3));
  });

  it.each([
    [cvId(9), cvId(9)],
    ['9', null],
    ['abc', null],
    ['-3', null]
  ])('reads %s from a reloaded tab as %s', async (raw, expected) => {
    window.sessionStorage.setItem('aptum_cv', raw);
    vi.resetModules();
    const fresh = await import('@/lib/cvs/cv-binding');

    expect(fresh.getBoundCv()).toBe(expected);
  });
});
