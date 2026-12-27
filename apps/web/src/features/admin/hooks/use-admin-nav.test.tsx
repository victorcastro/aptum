import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { CurrentUserRead } from '@/lib/api/generated/models';
import { adminFixture, moderatorFixture, userFixture } from '@/test/fixtures';
import { json, stubFetch } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { useAdminNavItems } from './use-admin-nav';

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
