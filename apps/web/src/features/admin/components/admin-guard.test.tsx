import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { CurrentUserRead } from '@/lib/api/generated/models';
import { adminFixture, moderatorFixture } from '@/test/fixtures';
import { json, stubFetch } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { AdminGuard } from './admin-guard';

const asUser = (user: CurrentUserRead) =>
  stubFetch({ 'GET /api/proxy/users/me': () => json(user) });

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
