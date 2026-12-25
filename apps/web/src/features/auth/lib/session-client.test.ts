import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { bindAccount, getBoundAccount, resetAccountBinding } from '@/lib/auth/account-binding';
import { cvExportPath } from '@/lib/profile/paths';
import { bindProfile, getBoundProfile } from '@/lib/profile/profile-binding';
import { json, stubFetch } from '@/test/utils';
import { cvId } from '@/test/fixtures';

vi.unmock('@/features/auth/lib/session-client');

const {
  endSession,
  findUnsavedChanges,
  leaveForPasswordChange,
  leaveForUnavailable,
  reloadForAccountChange,
  reloadForProfileChange,
  SessionError,
  signIn,
  unsavedChangesWarning
} = await import('./session-client');

const assign = vi.fn();
const credentials = { email: 'alice@example.com', password: 'correct horse battery' };

function showPage(pathname: string, search = '') {
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { ...window.location, pathname, search, assign }
  });
}

describe('session client', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    resetAccountBinding();
    assign.mockClear();
    showPage('/');
  });

  afterEach(() => resetAccountBinding());

  it('signs in, binds the tab and forgets the previous profile', async () => {
    bindProfile(cvId(4));
    const otherTab = new BroadcastChannel('aptum-account');
    const announced = new Promise((resolve) =>
      otherTab.addEventListener('message', (event: MessageEvent) => resolve(event.data))
    );
    stubFetch({
      'POST /api/auth/session': (init) => {
        expect(JSON.parse(String(init?.body))).toEqual(credentials);
        return json({ id: 7, email: 'alice@example.com', must_change_password: false });
      }
    });

    await signIn(credentials);

    expect(getBoundAccount()).toBe(7);
    expect(getBoundProfile()).toBeNull();
    expect(await announced).toMatchObject({ type: 'activated', id: 7 });
    otherTab.close();
    expect(JSON.stringify({ ...window.localStorage, ...window.sessionStorage })).not.toContain(
      credentials.password
    );
  });

  it('reports why the sign-in failed, with the wait time', async () => {
    stubFetch({
      'POST /api/auth/session': () =>
        new Response('{"detail":"Too many attempts"}', {
          status: 429,
          headers: { 'retry-after': '90' }
        })
    });

    const failure = await signIn(credentials).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(SessionError);
    expect(failure).toMatchObject({
      status: 429,
      message: 'Too many attempts',
      retryAfterSeconds: 90
    });
    expect(getBoundAccount()).toBeNull();
  });

  it.each([
    ['Database unavailable', '/unavailable?next=%2Flogin'],
    ['Setup required', '/setup']
  ])('leaves the login page on 503 %s', async (detail, path) => {
    showPage('/login');
    stubFetch({ 'POST /api/auth/session': () => json({ detail }, 503) });
    await expect(signIn(credentials)).rejects.toMatchObject({ status: 503 });
    expect(assign).toHaveBeenCalledExactlyOnceWith(path);
  });

  it('stays on a page with unsaved changes when the database is down', () => {
    const { unmount } = renderHook(() => useUnsavedChanges(true));
    leaveForUnavailable();
    expect(assign).not.toHaveBeenCalled();
    unmount();
    leaveForUnavailable();
    expect(assign).toHaveBeenCalledOnce();
  });

  it('ends the session once, clears the cookie and goes to login', async () => {
    const fetchMock = stubFetch({
      'DELETE /api/auth/session': () => new Response(null, { status: 204 })
    });
    bindAccount(7);
    bindProfile(cvId(4));

    await Promise.all([endSession('expired'), endSession('expired')]);

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(assign).toHaveBeenCalledExactlyOnceWith('/login?reason=expired');
    expect(getBoundAccount()).toBeNull();
    expect(getBoundProfile()).toBeNull();
  });

  it('comes back to the same page after a forced password change', () => {
    showPage('/dashboard/settings', '?format=word');
    leaveForPasswordChange();
    expect(assign).toHaveBeenCalledWith(
      '/change-password?next=%2Fdashboard%2Fsettings%3Fformat%3Dword'
    );

    assign.mockClear();
    showPage('/change-password');
    leaveForPasswordChange();
    expect(assign).not.toHaveBeenCalled();
  });

  it('keeps the first notice when a late 409 reloads again', () => {
    reloadForAccountChange('First');
    reloadForAccountChange('Second');
    expect(window.sessionStorage.getItem('aptum_account_notice')).toBe('First');
  });

  it('reloads for another account on the page it was showing', () => {
    showPage('/dashboard/skills', '?tab=2');
    bindProfile(cvId(4));

    reloadForAccountChange('The active account changed in another tab.');

    expect(assign).toHaveBeenCalledWith('/dashboard/skills?tab=2');
    expect(getBoundProfile()).toBeNull();
  });

  it('changes profile with a reload that keeps the page and the account', () => {
    bindAccount(7);
    reloadForProfileChange(cvId(5), 'Switched to Backend');

    expect(getBoundProfile()).toBe(cvId(5));
    expect(getBoundAccount()).toBe(7);
    expect(assign).toHaveBeenCalledOnce();
    expect(window.sessionStorage.getItem('aptum_account_notice')).toBe('Switched to Backend');

    reloadForProfileChange(null, 'Gone');
    expect(getBoundProfile()).toBeNull();
  });

  it('leaves the address of a CV that is not available', () => {
    showPage(cvExportPath(cvId(5)), '?format=word');
    reloadForProfileChange(null, 'Gone');
    expect(assign).toHaveBeenLastCalledWith('/dashboard/cv');

    reloadForAccountChange('Other account');
    expect(assign).toHaveBeenLastCalledWith('/dashboard/cv');

    showPage('/dashboard/cvs');
    reloadForProfileChange(null, 'Deleted');
    expect(assign).toHaveBeenLastCalledWith('/dashboard/cvs');
  });

  it.each([
    ['counts other tabs with unsaved changes', (id: string) => id, 1],
    ['ignores replies to another question', () => 'old', 0]
  ])('%s', async (_label, replyId, elsewhere) => {
    const otherTab = new BroadcastChannel('aptum-account');
    const reply = otherTab.postMessage.bind(otherTab);
    otherTab.addEventListener('message', (event: MessageEvent) => {
      if (event.data.type !== 'unsaved-query') return;
      reply({
        type: 'unsaved-reply',
        requestId: replyId(event.data.requestId),
        dirty: true,
        from: 'other-tab'
      });
    });

    const tabs = await findUnsavedChanges(50);
    otherTab.close();

    expect(tabs).toEqual({ here: false, elsewhere });
  });

  it('words the unsaved changes warning', () => {
    expect(unsavedChangesWarning({ here: false, elsewhere: 0 })).toBeNull();
    expect(unsavedChangesWarning({ here: true, elsewhere: 0 })).toBe(
      'This tab has unsaved changes. They will be lost.'
    );
    expect(unsavedChangesWarning({ here: false, elsewhere: 1 })).toBe(
      'Another open tab has unsaved changes. They will be lost.'
    );
    expect(unsavedChangesWarning({ here: true, elsewhere: 2 })).toBe(
      'This tab and 2 other open tabs have unsaved changes. They will be lost.'
    );
  });
});
