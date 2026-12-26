import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { CurrentUserRead } from '@/lib/api/generated/models';
import { adminFixture, moderatorFixture, userFixture } from '@/test/fixtures';
import { json, renderWithQuery, stubFetch } from '@/test/utils';
import { useAdminNavItems } from '../hooks/use-admin-nav';
import { AdminGuard } from './admin-guard';

function AdminNav() {
  const items = useAdminNavItems();
  return (
    <ul aria-label='Administration'>
      {items.map((item) => (
        <li key={item.url}>{item.title}</li>
      ))}
    </ul>
  );
}

const asUser = (user: CurrentUserRead) =>
  stubFetch({ 'GET /api/proxy/users/me': () => json(user) });

describe('admin navigation', () => {
  it('shows nothing to a user without admin permissions', async () => {
    asUser(userFixture);
    renderWithQuery(<AdminNav />);
    await screen.findByRole('list', { name: 'Administration' });
    expect(screen.queryByText('Users')).toBeNull();
    expect(screen.queryByText('Roles')).toBeNull();
    expect(screen.queryByText('Audit log')).toBeNull();
  });

  it('shows Users and Roles but not the audit log to a moderator', async () => {
    asUser(moderatorFixture);
    renderWithQuery(<AdminNav />);
    expect(await screen.findByText('Users')).toBeTruthy();
    expect(screen.getByText('Roles')).toBeTruthy();
    expect(screen.queryByText('Audit log')).toBeNull();
    expect(screen.queryByText('System info')).toBeNull();
  });

  it('shows only the catalog entries the permissions allow', async () => {
    asUser({ ...userFixture, permissions: ['industry:manage'] });
    renderWithQuery(<AdminNav />);
    expect(await screen.findByText('Industries')).toBeTruthy();
    expect(screen.queryByText('Companies')).toBeNull();
    expect(screen.queryByText('Skills')).toBeNull();
    expect(screen.queryByText('Degrees')).toBeNull();
  });

  it('shows the access and system entries to an admin', async () => {
    asUser(adminFixture);
    renderWithQuery(<AdminNav />);
    expect(await screen.findByText('Users')).toBeTruthy();
    expect(screen.getByText('Audit log')).toBeTruthy();
    expect(screen.getByText('System info')).toBeTruthy();
  });
});

describe('AdminGuard', () => {
  it('blocks a page the user has no permission for', async () => {
    asUser(moderatorFixture);
    renderWithQuery(
      <AdminGuard permissions={['audit:read']}>
        <p>Audit table</p>
      </AdminGuard>
    );
    expect(await screen.findByText('You do not have access to this page')).toBeTruthy();
    expect(screen.queryByText('Audit table')).toBeNull();
  });

  it('renders the page with the permission', async () => {
    asUser(adminFixture);
    renderWithQuery(
      <AdminGuard permissions={['audit:read']}>
        <p>Audit table</p>
      </AdminGuard>
    );
    expect(await screen.findByText('Audit table')).toBeTruthy();
  });
});
