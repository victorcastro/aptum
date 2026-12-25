import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { toast } from 'sonner';
import { describe, expect, it, vi } from 'vitest';

import type { AdminUserRead, CurrentUserRead, RoleRead } from '@/lib/api/generated/models';
import { adminFixture, moderatorFixture, userFixture } from '@/test/fixtures';
import { json, renderWithQuery, stubFetch } from '@/test/utils';
import { UsersTable } from './users-table';

const row = (user: CurrentUserRead): AdminUserRead => ({
  id: user.id,
  email: user.email,
  is_active: user.is_active,
  role: user.role,
  created_at: '2026-10-01T10:00:00Z'
});

const other: AdminUserRead = {
  id: 9,
  email: 'other@example.com',
  is_active: true,
  role: 'user',
  created_at: '2026-10-02T10:00:00Z'
};

const LIST = 'GET /api/proxy/admin/users?limit=20&offset=0';
const ROLES = 'GET /api/proxy/admin/roles';

const role = (id: number, name: string, permissions: string[], is_system = true): RoleRead => ({
  id,
  name,
  description: '',
  is_system,
  permissions,
  users_count: 1
});

const rolesFixture: RoleRead[] = [
  role(1, 'admin', adminFixture.permissions),
  role(2, 'auditor', ['audit:read'], false),
  role(3, 'moderator', moderatorFixture.permissions),
  role(4, 'user', [])
];

function renderAs(me: CurrentUserRead, routes: Parameters<typeof stubFetch>[0] = {}) {
  const fetchMock = stubFetch({
    'GET /api/proxy/users/me': () => json(me),
    [LIST]: () => json({ items: [row(me), other], total: 2 }),
    [ROLES]: () => json(rolesFixture),
    ...routes
  });
  renderWithQuery(
    <NuqsTestingAdapter>
      <UsersTable />
    </NuqsTestingAdapter>
  );
  return fetchMock;
}

const isDisabled = (element: HTMLElement) =>
  element.hasAttribute('disabled') ||
  element.getAttribute('aria-disabled') === 'true' ||
  element.hasAttribute('data-disabled');

const option = (name: string) => screen.findByRole('option', { name });

const rowOf = async (email: string) => {
  const cell = await screen.findByText(email);
  const tr = cell.closest('tr');
  if (!tr) throw new Error(`No row for ${email}`);
  return within(tr);
};

describe('UsersTable', () => {
  it('lets an admin change roles and status, except on their own row', async () => {
    renderAs(adminFixture);

    const others = await rowOf('other@example.com');
    expect(others.getByRole('combobox', { name: 'Role of other@example.com' })).toBeTruthy();
    expect(isDisabled(others.getByRole('switch', { name: 'Deactivate other@example.com' }))).toBe(
      false
    );

    const mine = await rowOf(adminFixture.email);
    expect(isDisabled(mine.getByRole('combobox', { name: `Role of ${adminFixture.email}` }))).toBe(
      true
    );
    expect(isDisabled(mine.getByRole('switch', { name: `Deactivate ${adminFixture.email}` }))).toBe(
      true
    );
    expect(mine.getByText('You')).toBeTruthy();
  });

  it('shows a moderator read-only role and status', async () => {
    renderAs(moderatorFixture);

    const others = await rowOf('other@example.com');
    expect(others.queryByRole('combobox')).toBeNull();
    expect(others.queryByRole('switch')).toBeNull();
    expect(others.getByText('user')).toBeTruthy();
    expect(others.getByText('Active')).toBeTruthy();
  });

  it('shows the 409 detail when the server refuses a change', async () => {
    const detail = 'This would leave no active admin';
    const toastError = vi.spyOn(toast, 'error');
    const fetchMock = renderAs(adminFixture, {
      'PATCH /api/proxy/admin/users/9/active': () => json({ detail }, 409)
    });

    const others = await rowOf('other@example.com');
    await userEvent.click(others.getByRole('switch', { name: 'Deactivate other@example.com' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith(detail));
    const body = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH')?.[1]?.body;
    expect(JSON.parse(String(body))).toEqual({ is_active: false });
  });

  it('sends the role filter and email search to the API', async () => {
    const fetchMock = stubFetch({
      'GET /api/proxy/users/me': () => json(adminFixture),
      [ROLES]: () => json(rolesFixture),
      'GET /api/proxy/admin/users?role=moderator&q=jane&limit=20&offset=0': () =>
        json({ items: [], total: 0 })
    });
    renderWithQuery(
      <NuqsTestingAdapter searchParams='?role=moderator&q=jane'>
        <UsersTable />
      </NuqsTestingAdapter>
    );
    expect(await screen.findByText('No results.')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/proxy/admin/users?role=moderator&q=jane&limit=20&offset=0',
      expect.anything()
    );
  });

  it('offers the roles from the API and disables the ones the caller cannot grant', async () => {
    const delegate: CurrentUserRead = {
      ...userFixture,
      id: 5,
      email: 'delegate@example.com',
      role: 'user_manager',
      permissions: ['user:list_read', 'user:manage_roles', 'role:read', 'audit:read']
    };
    renderAs(delegate);

    const others = await rowOf('other@example.com');
    await userEvent.click(others.getByRole('combobox', { name: 'Role of other@example.com' }));

    expect(isDisabled(await option('admin'))).toBe(true);
    expect(isDisabled(await option('moderator'))).toBe(true);
    expect(isDisabled(await option('auditor'))).toBe(false);
    expect(isDisabled(await option('user'))).toBe(false);
  });

  it('falls back to a text filter and a read-only role without role:read', async () => {
    const manager: CurrentUserRead = {
      ...userFixture,
      id: 6,
      email: 'manager@example.com',
      role: 'user_manager',
      permissions: ['user:list_read', 'user:manage_roles']
    };
    const fetchMock = renderAs(manager);

    const others = await rowOf('other@example.com');
    expect(others.queryByRole('combobox')).toBeNull();
    expect(screen.getByRole('searchbox', { name: 'Filter by role' })).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/admin/roles'))).toBe(false);
  });

  it('creates a user with a temporary password', async () => {
    const fetchMock = renderAs(adminFixture, {
      'POST /api/proxy/admin/users': () => json({ ...other, id: 10, email: 'new@example.com' }, 201)
    });
    await userEvent.click(await screen.findByRole('button', { name: 'New user' }));
    await userEvent.type(screen.getByLabelText(/^Email/), 'new@example.com');
    await userEvent.selectOptions(screen.getByLabelText('Role'), 'moderator');
    await userEvent.type(screen.getByLabelText(/^Temporary password/), 'temporary password');
    await userEvent.click(screen.getByRole('button', { name: 'Create user' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const body = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')?.[1]?.body;
    expect(JSON.parse(String(body))).toEqual({
      email: 'new@example.com',
      role: 'moderator',
      password: 'temporary password'
    });
  });

  it('shows an email in use on its field', async () => {
    renderAs(adminFixture, {
      'POST /api/proxy/admin/users': () => json({ detail: 'Email already in use' }, 409)
    });
    await userEvent.click(await screen.findByRole('button', { name: 'New user' }));
    await userEvent.type(screen.getByLabelText(/^Email/), 'jane@example.com');
    await userEvent.type(screen.getByLabelText(/^Temporary password/), 'temporary password');
    await userEvent.click(screen.getByRole('button', { name: 'Create user' }));
    expect(await screen.findByText('Email already in use')).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('shows a role that no longer exists on its field', async () => {
    renderAs(adminFixture, {
      'POST /api/proxy/admin/users': () => json({ detail: 'Role not found' }, 404)
    });
    await userEvent.click(await screen.findByRole('button', { name: 'New user' }));
    await userEvent.type(screen.getByLabelText(/^Email/), 'new@example.com');
    await userEvent.type(screen.getByLabelText(/^Temporary password/), 'temporary password');
    await userEvent.click(screen.getByRole('button', { name: 'Create user' }));
    expect(await screen.findByText('Role not found')).toBeTruthy();
  });

  it('resets the password of another user, never your own', async () => {
    const fetchMock = renderAs(adminFixture, {
      'POST /api/proxy/admin/users/9/password': () => new Response(null, { status: 204 })
    });
    const mine = await rowOf(adminFixture.email);
    expect(isDisabled(mine.getByRole('button', { name: /^Reset password/ }))).toBe(true);

    const others = await rowOf('other@example.com');
    await userEvent.click(others.getByRole('button', { name: /^Reset password/ }));
    await userEvent.type(screen.getByLabelText(/^Temporary password/), 'temporary password');
    await userEvent.click(screen.getByRole('button', { name: 'Reset password' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const body = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')?.[1]?.body;
    expect(JSON.parse(String(body))).toEqual({ password: 'temporary password' });
  });

  it('hides both actions without their permissions', async () => {
    renderAs(moderatorFixture);
    await rowOf('other@example.com');
    expect(screen.queryByRole('button', { name: 'New user' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Reset password/ })).toBeNull();
  });
});
