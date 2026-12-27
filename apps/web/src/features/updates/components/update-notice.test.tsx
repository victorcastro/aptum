import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { SidebarProvider } from '@/components/ui/sidebar';
import type { CurrentUserRead } from '@/lib/api/generated/models';
import { adminFixture, moderatorFixture } from '@/test/fixtures';
import { json, stubFetch } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { UpdateNotice } from './update-notice';

const UPDATES = 'GET /api/updates';

function renderNotice(user: CurrentUserRead, updates: () => Response) {
  const updatesMock = vi.fn(updates);
  const fetchMock = stubFetch({
    'GET /api/proxy/users/me': () => json(user),
    [UPDATES]: updatesMock
  });
  renderWithQuery(
    <SidebarProvider>
      <ul>
        <UpdateNotice />
      </ul>
    </SidebarProvider>
  );
  return { fetchMock, updatesMock };
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_APP_VERSION', '0.1.0');
});

it('tells an administrator how to update and links to the release', async () => {
  renderNotice(adminFixture, () => json({ available: '0.2.0' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Version 0.2.0 available' }));
  expect(await screen.findByText('APTUM_VERSION=0.2.0')).toBeTruthy();
  expect(screen.getByText(/docker compose pull/)).toBeTruthy();
  expect(screen.getByText(/You have version 0\.1\.0/)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'See what is new' }).getAttribute('href')).toBe(
    'https://github.com/victorcastro/aptum/releases/tag/v0.2.0'
  );
});

it.each([
  ['there is nothing new', () => json({ available: null })],
  ['the check fails', () => json({ detail: 'x' }, 502)]
])('shows nothing when %s', async (_name, updates) => {
  const { updatesMock } = renderNotice(adminFixture, updates);
  await waitFor(() => expect(updatesMock).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole('button', { name: /available/ })).toBeNull();
});

it('does not ask for anyone who is not an administrator', async () => {
  const { fetchMock, updatesMock } = renderNotice(moderatorFixture, () =>
    json({ available: '0.2.0' })
  );
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  await Promise.resolve();
  expect(updatesMock).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: /available/ })).toBeNull();
});
