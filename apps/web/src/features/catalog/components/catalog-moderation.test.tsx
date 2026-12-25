import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { toast } from 'sonner';
import { describe, expect, it, vi } from 'vitest';

import type { CompanyRead, CurrentUserRead } from '@/lib/api/generated/models';
import { adminFixture, countriesFixture, moderatorFixture, userFixture } from '@/test/fixtures';
import { json, renderWithQuery, stubFetch } from '@/test/utils';
import { CatalogView } from './catalog-view';
import { CompanyActions } from './company-moderation';
import { SkillModeration } from './skill-moderation';

const acme: CompanyRead = {
  id: 7,
  name: 'Acme',
  industry: null,
  city: null,
  country_code: null,
  website: null,
  logo_url: null,
  is_consultancy: false,
  can_edit: true
};

const globex: CompanyRead = { ...acme, id: 8, name: 'Globex' };

function asUser(user: CurrentUserRead, routes: Parameters<typeof stubFetch>[0] = {}) {
  return stubFetch({
    'GET /api/proxy/users/me': () => json(user),
    'GET /api/proxy/commons/countries': () => json(countriesFixture),
    'GET /api/proxy/companies/industries': () => json([]),
    ...routes
  });
}

const isMerge = ([url]: Parameters<typeof fetch>) => String(url).endsWith('/merge');

async function openActions(name = 'Acme') {
  await userEvent.click(await screen.findByRole('button', { name: `Open actions for ${name}` }));
}

describe('CompanyActions', () => {
  it('gives an admin edit, merge and delete', async () => {
    asUser(adminFixture);
    renderWithQuery(<CompanyActions company={acme} />);
    await openActions();
    expect(await screen.findByRole('menuitem', { name: /Edit/ })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Merge/ })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Delete/ })).toBeTruthy();
  });

  it('gives a moderator edit and delete but not merge', async () => {
    asUser(moderatorFixture);
    renderWithQuery(<CompanyActions company={acme} />);
    await openActions();
    expect(await screen.findByRole('menuitem', { name: /Delete/ })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Edit/ })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: /Merge/ })).toBeNull();
  });

  it('shows nothing without permissions or can_edit', async () => {
    const fetchMock = asUser(userFixture);
    renderWithQuery(<CompanyActions company={{ ...acme, can_edit: false }} />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Open actions for Acme' })).toBeNull();
  });

  it('shows the 409 detail when a company in use cannot be deleted', async () => {
    const detail = 'Company is used by experiences; merge it instead';
    const toastError = vi.spyOn(toast, 'error');
    asUser(adminFixture, { 'DELETE /api/proxy/companies/7': () => json({ detail }, 409) });
    renderWithQuery(<CompanyActions company={acme} />);

    await openActions();
    await userEvent.click(await screen.findByRole('menuitem', { name: /Delete/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith(detail));
  });

  it('merges only after the confirmation', async () => {
    const fetchMock = asUser(adminFixture, {
      'GET /api/proxy/companies': () => json([acme, globex]),
      'GET /api/proxy/companies?q=Glo': () => json([acme, globex]),
      'POST /api/proxy/companies/7/merge': () => json(globex)
    });
    const toastSuccess = vi.spyOn(toast, 'success');
    renderWithQuery(<CompanyActions company={acme} />);

    await openActions();
    await userEvent.click(await screen.findByRole('menuitem', { name: /Merge/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Merge into' }));
    await userEvent.type(await screen.findByPlaceholderText('Type a company name…'), 'Glo');
    expect(screen.queryByRole('option', { name: /Acme/ })).toBeNull();
    await userEvent.click(await screen.findByRole('option', { name: /Globex/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Merge…' }));

    expect(fetchMock.mock.calls.some(isMerge)).toBe(false);
    expect(await screen.findByText(/This cannot be undone/)).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Merge companies' }));

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Acme was merged into Globex'));
    const call = fetchMock.mock.calls.find(isMerge);
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ target_id: 8 });
  });
});

function renderCatalog(user: CurrentUserRead) {
  asUser(user);
  renderWithQuery(
    <NuqsTestingAdapter>
      <CatalogView />
    </NuqsTestingAdapter>
  );
}

describe('CatalogView', () => {
  it('shows a moderator every catalog tab', async () => {
    renderCatalog(moderatorFixture);
    expect(await screen.findByRole('tab', { name: 'Companies' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Skills' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Industries' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Degrees' })).toBeTruthy();
  });

  it('hides the Degrees tab without degree:manage', async () => {
    renderCatalog({ ...userFixture, permissions: ['industry:manage'] });
    await screen.findByRole('tab', { name: 'Industries' });
    expect(screen.queryByRole('tab', { name: 'Degrees' })).toBeNull();
  });

  it('lists the companies before anything is typed', async () => {
    asUser(moderatorFixture, { 'GET /api/proxy/companies': () => json([acme, globex]) });
    renderWithQuery(
      <NuqsTestingAdapter>
        <CatalogView />
      </NuqsTestingAdapter>
    );
    expect(await screen.findByText('Acme')).toBeTruthy();
    expect(screen.getByText('Globex')).toBeTruthy();
  });

  it('shows only the tabs the permissions allow', async () => {
    renderCatalog({ ...userFixture, permissions: ['industry:manage'] });
    expect(await screen.findByRole('tab', { name: 'Industries' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Companies' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Skills' })).toBeNull();
  });
});

describe('SkillModeration', () => {
  it('lists the skills before anything is typed', async () => {
    stubFetch({ 'GET /api/proxy/skills': () => json([{ id: 4, name: 'Python', slug: 'python' }]) });
    renderWithQuery(<SkillModeration />);
    expect(await screen.findByText('Python')).toBeTruthy();
  });

  it('shows the 409 detail when the new name clashes', async () => {
    const detail = 'Another skill has the same name';
    const toastError = vi.spyOn(toast, 'error');
    const fetchMock = stubFetch({
      'GET /api/proxy/skills': () => json([]),
      'GET /api/proxy/skills?q=py': () => json([{ id: 4, name: 'Pyhton', slug: 'pyhton' }]),
      'PATCH /api/proxy/skills/4': () => json({ detail }, 409)
    });
    renderWithQuery(<SkillModeration />);

    await userEvent.type(screen.getByLabelText('Search skills'), 'py');
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Pyhton' }));
    const name = await screen.findByLabelText(/Name/);
    await userEvent.clear(name);
    await userEvent.type(name, 'Python');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith(detail));
    const call = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ name: 'Python' });
  });
});
