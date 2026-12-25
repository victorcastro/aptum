import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { Toaster, toast } from 'sonner';
import { expect, it, vi } from 'vitest';

import { reloadForProfileChange } from '@/features/auth/lib/session-client';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { leaveMissingProfile } from './leave-missing-profile';

it('shows one notice, with the way out, when the failed request shows its error too', async () => {
  vi.mocked(reloadForProfileChange).mockClear();
  render(<Toaster />);
  renderHook(() => useUnsavedChanges(true));

  act(() => {
    leaveMissingProfile('Gone');
    toast.error('Gone');
    toast.error('Something else');
  });

  await waitFor(() => expect(screen.getAllByText('Gone')).toHaveLength(2));
  await waitFor(() => expect(screen.getAllByText('Gone')).toHaveLength(1));
  expect(screen.getByText('Something else')).toBeTruthy();
  expect(reloadForProfileChange).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Open default CV' }));
  expect(reloadForProfileChange).toHaveBeenCalledWith(null, expect.stringContaining('Gone'));
});
