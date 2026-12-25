import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { describe, expect, it, vi } from 'vitest';

import type { CurrentUserRead, RoleRead } from '@/lib/api/generated/models';
import { adminFixture, moderatorFixture } from '@/test/fixtures';
import { json, renderWithQuery, stubFetch } from '@/test/utils';
import { RolesView } from './roles-view';

const permissionsFixture = [
  { code: 'audit:read', description: 'Read the audit log' },
  { code: 'company:delete', description: 'Delete companies' },
  { code: 'role:read', description: 'Read roles' }
];

const rolesFixture: RoleRead[] = [
  {
    id: 1,
    name: 'admin',
    description: 'Everything',
    is_system: true,
    permissions: adminFixture.permissions,
    users_count: 1
  },
  {
    id: 4,
    name: 'auditor',
    description: 'Reads the audit log',
    is_system: false,
    permissions: ['audit:read'],
    users_count: 0
  },
  {
    id: 5,
    name: 'support',
    description: '',
    is_system: false,
    permissions: [],
    users_count: 3
  },
  {
    id: 2,
    name: 'user',
    description: 'Default role',
    is_system: true,
    permissions: [],
    users_count: 10
  }
];

function renderAs(me: CurrentUserRead, routes: Parameters<typeof stubFetch>[0] = {}) {
  const fetchMock = stubFetch({
    'GET /api/proxy/users/me': () => json(me),
    'GET /api/proxy/admin/roles': () => json(rolesFixture),
    'GET /api/proxy/admin/permissions': () => json(permissionsFixture),
    ...routes
  });
  renderWithQuery(<RolesView />);
  return fetchMock;
}

const rowOf = async (name: string) => {
  const cell = await screen.findByText(name, { selector: 'td span' });
  const tr = cell.closest('tr');
  if (!tr) throw new Error(`No row for ${name}`);
  return within(tr);
};

const isDisabled = (element: HTMLElement) =>
  element.hasAttribute('disabled') ||
  element.getAttribute('aria-disabled') === 'true' ||
  element.hasAttribute('data-disabled');

describe('RolesView', () => {
  it('shows a moderator every role read-only', async () => {
    renderAs(moderatorFixture);

    const user = await rowOf('user');
    expect(user.getByText('System')).toBeTruthy();
    expect(user.getByText('10')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'New role' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Delete/ })).toBeNull();

    await userEvent.click(user.getByRole('button', { name: 'View user' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Read the audit log')).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'Save changes' })).toBeNull();
    for (const checkbox of within(dialog).getAllByRole('checkbox')) {
      expect(isDisabled(checkbox)).toBe(true);
    }
  });

  it('disables deleting system roles and roles still assigned', async () => {
    renderAs(adminFixture);

    expect(isDisabled((await rowOf('user')).getByRole('button', { name: 'Delete user' }))).toBe(
      true
    );
    expect(
      isDisabled((await rowOf('support')).getByRole('button', { name: 'Delete support' }))
    ).toBe(true);
    expect(
      isDisabled((await rowOf('auditor')).getByRole('button', { name: 'Delete auditor' }))
    ).toBe(false);
    expect((await rowOf('admin')).getByRole('button', { name: 'View admin' })).toBeTruthy();
  });

  it('creates a role with the checked permissions', async () => {
    const created = { ...rolesFixture[1], id: 9 };
    const fetchMock = renderAs(adminFixture, {
      'POST /api/proxy/admin/roles': () => json(created, 201)
    });

    await userEvent.click(await screen.findByRole('button', { name: 'New role' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Name/), 'Bad Name');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create role' }));
    expect(await within(dialog).findByText(/lowercase letters, digits or _/)).toBeTruthy();

    await userEvent.clear(within(dialog).getByLabelText(/Name/));
    await userEvent.type(within(dialog).getByLabelText(/Name/), 'auditor');
    await userEvent.click(
      await within(dialog).findByRole('checkbox', { name: /Read the audit log/ })
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create role' }));

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true)
    );
    const body = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')?.[1]?.body;
    expect(JSON.parse(String(body))).toEqual({
      name: 'auditor',
      description: '',
      permissions: ['audit:read']
    });
  });

  it('sends only what changed and lets a non-admin grant only what they hold', async () => {
    const roleManager: CurrentUserRead = {
      ...moderatorFixture,
      role: 'role_manager',
      permissions: ['role:read', 'role:manage', 'audit:read']
    };
    const fetchMock = renderAs(roleManager, {
      'PATCH /api/proxy/admin/roles/5': () =>
        json({ ...rolesFixture[2], permissions: ['audit:read'] })
    });

    await userEvent.click((await rowOf('support')).getByRole('button', { name: 'Edit support' }));
    const dialog = await screen.findByRole('dialog');
    const deleteCompanies = await within(dialog).findByRole('checkbox', {
      name: /Delete companies/
    });
    expect(isDisabled(deleteCompanies)).toBe(true);
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /Read the audit log/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(true)
    );
    const body = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH')?.[1]?.body;
    expect(JSON.parse(String(body))).toEqual({ permissions: ['audit:read'] });
  });

  it('shows the server detail when a delete is refused', async () => {
    const detail = 'Role is assigned to 1 user(s); give them another role first';
    const toastError = vi.spyOn(toast, 'error');
    renderAs(adminFixture, {
      'DELETE /api/proxy/admin/roles/4': () => json({ detail }, 409)
    });

    await userEvent.click((await rowOf('auditor')).getByRole('button', { name: 'Delete auditor' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith(detail));
  });
});
