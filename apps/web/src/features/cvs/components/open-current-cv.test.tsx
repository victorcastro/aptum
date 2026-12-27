import { screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { cvPath } from '@/lib/cvs/paths';
import { cvId, cvFixture } from '@/test/fixtures';
import { json, stubFetch } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { OpenCurrentCv } from './open-current-cv';

const navigation = vi.hoisted(() => ({ query: '', router: { replace: vi.fn() } }));
vi.mock('next/navigation', () => ({
  useRouter: () => navigation.router,
  useSearchParams: () => new URLSearchParams(navigation.query)
}));

beforeEach(() => navigation.router.replace.mockClear());

it.each(['', 'edit=skills'])('opens the current CV and keeps the query "%s"', async (query) => {
  navigation.query = query;
  stubFetch({ 'GET /api/proxy/cvs/current': () => json(cvFixture) });
  renderWithQuery(<OpenCurrentCv />);

  await waitFor(() =>
    expect(navigation.router.replace).toHaveBeenCalledWith(
      `${cvPath(cvId(1))}${query && `?${query}`}`
    )
  );
});

it('offers a retry when the CV fails to load', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  stubFetch({ 'GET /api/proxy/cvs/current': () => json({}, 500) });
  renderWithQuery(<OpenCurrentCv />);

  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(navigation.router.replace).not.toHaveBeenCalled();
});
