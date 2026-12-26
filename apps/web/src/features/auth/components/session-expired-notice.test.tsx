import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { SessionExpiredNotice } from './session-expired-notice';

let search = '';
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(search) }));

it('can be closed', async () => {
  search = 'reason=expired';
  render(<SessionExpiredNotice />);
  expect(screen.getByRole('alert').textContent).toContain('Session expired');
  await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
  expect(screen.queryByRole('alert')).toBeNull();
});

it('stays hidden without an expired session', () => {
  search = '';
  render(<SessionExpiredNotice />);
  expect(screen.queryByRole('alert')).toBeNull();
});
