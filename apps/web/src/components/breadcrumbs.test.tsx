import { screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { cvExportPath, cvPath } from '@/lib/cvs/paths';
import { cvId, cvFixture, userFixture } from '@/test/fixtures';
import { json, stubFetch } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { Breadcrumbs } from './breadcrumbs';

const page = vi.hoisted(() => ({ pathname: '' }));
vi.mock('next/navigation', () => ({ usePathname: () => page.pathname }));

const backend = {
  id: cvId(1),
  name: 'Backend',
  is_default: true,
  headline: null,
  created_at: '2026-12-22T12:00:00Z'
};

function setup(pathname: string, cvs = 2) {
  page.pathname = pathname;
  stubFetch({
    'GET /api/proxy/users/me': () => json(userFixture),
    'GET /api/proxy/cvs': () =>
      json([backend, { ...backend, id: cvId(2), name: 'Data', is_default: false }].slice(0, cvs)),
    'GET /api/proxy/cvs/current': () => json({ ...cvFixture, name: 'Backend' })
  });
  renderWithQuery(<Breadcrumbs />);
}

beforeEach(() => {
  page.pathname = '';
});

it('leads from the export page to the CV and the list', async () => {
  setup(cvExportPath(cvId(1)));

  const cv = await screen.findByRole('link', { name: 'Backend' });
  expect(cv.getAttribute('href')).toBe(cvPath(cvId(1)));
  const list = await screen.findByRole('link', { name: 'My CVs' });
  expect(list.getAttribute('href')).toBe('/dashboard/cvs');
  expect(screen.getByText('Export').getAttribute('aria-current')).toBe('page');
  expect(screen.getByRole('link', { name: 'Back to Backend' }).getAttribute('href')).toBe(
    cvPath(cvId(1))
  );
});

it('leaves the list out when the account has one CV', async () => {
  setup(cvPath(cvId(1)), 1);

  expect((await screen.findByText('Backend')).getAttribute('aria-current')).toBe('page');
  expect(screen.queryByRole('link', { name: 'My CVs' })).toBeNull();
});

it('names the other pages', () => {
  setup('/dashboard/ai-assistant');
  expect(screen.getByText('AI Assistant').getAttribute('aria-current')).toBe('page');
});
