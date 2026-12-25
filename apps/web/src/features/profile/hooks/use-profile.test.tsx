import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { trackEvent } from '@/lib/analytics';
import { getListMyProfilesQueryKey } from '@/lib/api/generated/endpoints/profiles/profiles';
import { json, stubFetch } from '@/test/utils';
import { useSaveProfile, useSectionSave, useToggleActive } from './use-profile';

vi.mock('@/lib/analytics', () => ({ trackEvent: vi.fn() }));

function wrapper({ children }: { children: React.ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } }
  });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

describe('CV item analytics', () => {
  beforeEach(() => {
    vi.mocked(trackEvent).mockReset();
    stubFetch({
      'GET /api/proxy/profile/me': () => json({}),
      'GET /api/proxy/profile/me/languages': () => json([]),
      'GET /api/proxy/profile/me/skills/grouped': () => json({ total: 0, groups: [] })
    });
  });

  it('tracks a saved item with its section and action, without its content', async () => {
    const { result } = renderHook(() => useSectionSave('Experience', () => {}), { wrapper });
    await act(() => result.current('added', async () => ({ position: 'Staff Engineer' })));
    expect(trackEvent).toHaveBeenCalledWith('cv_item_saved', {
      section: 'Experience',
      action: 'added'
    });
  });

  it('does not track a save that failed', async () => {
    const { result } = renderHook(() => useSectionSave('Education', () => {}), { wrapper });
    await act(() =>
      result.current('updated', async () => {
        throw new Error('boom');
      })
    );
    expect(trackEvent).not.toHaveBeenCalled();
  });

  it('tracks turning an item on or off in the CV', async () => {
    const update = vi.fn(async (id: number, data: { is_active: boolean }) => ({ id, ...data }));
    const { result } = renderHook(() => useToggleActive('educations', update), { wrapper });
    act(() => result.current.mutate({ id: 3, is_active: false }));
    await waitFor(() =>
      expect(trackEvent).toHaveBeenCalledWith('cv_item_toggled', {
        section: 'educations',
        active: false
      })
    );
  });

  it('does not track a toggle that failed', async () => {
    const update = vi.fn(async () => {
      throw new Error('boom');
    });
    const { result } = renderHook(() => useToggleActive('projects', update), { wrapper });
    act(() => result.current.mutate({ id: 1, is_active: true }));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(trackEvent).not.toHaveBeenCalled();
  });
});

it('refreshes the headline in the list of profiles after a save', async () => {
  stubFetch({ 'PATCH /api/proxy/profile/me': () => json({ id: 1, headline: 'New' }) });
  const queryClient = new QueryClient();
  queryClient.setQueryData(getListMyProfilesQueryKey(), []);
  const { result } = renderHook(() => useSaveProfile('Profile', () => {}), {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
  });

  await act(() => result.current({ headline: 'New' }));

  expect(queryClient.getQueryState(getListMyProfilesQueryKey())?.isInvalidated).toBe(true);
});
