import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { Toaster, toast } from 'sonner';
import { expect, it, vi } from 'vitest';

import { reloadForCvChange } from '@/lib/auth/session-client';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { leaveMissingCv } from './leave-missing-cv';

it('shows one notice, with the way out, when the failed request shows its error too', async () => {
  vi.mocked(reloadForCvChange).mockClear();
  render(<Toaster />);
  renderHook(() => useUnsavedChanges(true));

  act(() => {
    leaveMissingCv('Gone');
    toast.error('Gone');
    toast.error('Something else');
  });

  await waitFor(() => expect(screen.getAllByText('Gone')).toHaveLength(2));
  await waitFor(() => expect(screen.getAllByText('Gone')).toHaveLength(1));
  expect(screen.getByText('Something else')).toBeTruthy();
  expect(reloadForCvChange).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Open default CV' }));
  expect(reloadForCvChange).toHaveBeenCalledWith(null, expect.stringContaining('Gone'));
});
