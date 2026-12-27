import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';

import { userFixture } from '@/test/fixtures';
import { json, stubFetch } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { endSession } from '@/lib/auth/session-client';
import { ForcedPasswordChange } from './forced-password-change';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('next=%2Fdashboard%2Fsettings')
}));

const replace = vi.fn();
const ME = 'GET /api/proxy/users/me';
const PASSWORD = 'POST /api/proxy/users/me/password';
const me = (must_change_password: boolean) => () => json({ ...userFixture, must_change_password });

async function fill(current: string, next: string, confirmation = next) {
  await userEvent.type(await screen.findByLabelText(/^Current password/), current);
  await userEvent.type(screen.getByLabelText(/^New password/), next);
  await userEvent.type(screen.getByLabelText(/^Confirm new password/), confirmation);
  await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
}

beforeEach(() => {
  replace.mockClear();
  vi.stubGlobal('location', { ...window.location, replace });
});

it('changes the password and continues', async () => {
  const fetchMock = stubFetch({
    [ME]: me(true),
    [PASSWORD]: () => new Response(null, { status: 204 })
  });
  renderWithQuery(<ForcedPasswordChange />);

  await fill('temporary password', 'a much better password');

  await waitFor(() => expect(replace).toHaveBeenCalledWith('/dashboard/settings'));
  const body = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')?.[1]?.body;
  expect(JSON.parse(String(body))).toEqual({
    current_password: 'temporary password',
    new_password: 'a much better password'
  });
});

it.each([
  [400, 'Current password is incorrect', /^Current password/],
  [400, 'New password must be different', /^New password/]
])('shows %s %s on its field', async (status, detail, label) => {
  stubFetch({ [ME]: me(true), [PASSWORD]: () => json({ detail }, status) });
  renderWithQuery(<ForcedPasswordChange />);

  await fill('wrong password', 'a much better password');

  expect(await screen.findByText(detail)).toBeTruthy();
  expect(screen.getByLabelText(label).getAttribute('aria-invalid')).toBe('true');
  expect(replace).not.toHaveBeenCalled();
});

it('says how long to wait after too many wrong passwords', async () => {
  stubFetch({
    [ME]: me(true),
    [PASSWORD]: () =>
      new Response('{"detail":"Too many attempts"}', {
        status: 429,
        headers: { 'content-type': 'application/json', 'retry-after': '90' }
      })
  });
  renderWithQuery(<ForcedPasswordChange />);
  await fill('wrong password', 'a much better password');
  expect(await screen.findByText('Too many attempts. Wait 2 minutes and try again.')).toBeTruthy();
});

it.each([
  ['short', 'short', 'Use at least 8 characters'],
  ['a much better password', 'something else', 'Passwords do not match']
])('rejects %s / %s before asking the API', async (next, confirmation, message) => {
  const fetchMock = stubFetch({ [ME]: me(true) });
  renderWithQuery(<ForcedPasswordChange />);
  await fill('temporary password', next, confirmation);
  expect(await screen.findByText(message)).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledOnce();
});

it('lets the user sign out instead', async () => {
  stubFetch({ [ME]: me(true) });
  renderWithQuery(<ForcedPasswordChange />);
  await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
  expect(endSession).toHaveBeenCalledWith('signed-out');
});

it('leaves when no change is required', async () => {
  stubFetch({ [ME]: me(false) });
  renderWithQuery(<ForcedPasswordChange />);
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/dashboard/settings'));
});
