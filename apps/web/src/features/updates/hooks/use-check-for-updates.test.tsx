import { fireEvent, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { SidebarProvider } from '@/components/ui/sidebar';
import { Toaster } from '@/components/ui/sonner';
import { adminFixture } from '@/test/fixtures';
import { json, stubFetch } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { UpdateNotice } from '../components/update-notice';
import { useCheckForUpdates } from './use-check-for-updates';

function CheckButton() {
  const { mutate } = useCheckForUpdates();
  return <button onClick={() => mutate()}>Check</button>;
}

function renderCheck(answer: () => Response) {
  stubFetch({
    'GET /api/proxy/users/me': () => json(adminFixture),
    'GET /api/updates': () => json({ available: null }),
    'POST /api/updates': answer
  });
  renderWithQuery(
    <SidebarProvider>
      <UpdateNotice />
      <CheckButton />
      <Toaster />
    </SidebarProvider>
  );
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
}

it('shows the notice when the check finds a version', async () => {
  renderCheck(() => json({ available: '0.2.0' }));
  expect(await screen.findByText('Version 0.2.0 is available')).toBeTruthy();
  expect(await screen.findByRole('button', { name: 'Version 0.2.0 available' })).toBeTruthy();
});

it.each([
  ['there is nothing new', () => json({ available: null }), 'You have the latest version'],
  ['the check fails', () => json({ detail: 'Try later' }, 502), 'Try later']
])('says so when %s', async (_name, answer, message) => {
  renderCheck(answer);
  expect(await screen.findByText(message)).toBeTruthy();
});
