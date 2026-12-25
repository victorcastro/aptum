import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { describe, expect, it, vi } from 'vitest';

import type { CompanyRead, CompanySummary } from '@/lib/api/generated/models';
import { countriesFixture } from '@/test/fixtures';
import { json, renderWithQuery, stubFetch } from '@/test/utils';
import { CompanyCombobox } from './company-combobox';

const summary: CompanySummary = {
  id: 7,
  name: 'Acme',
  industry: null,
  city: null,
  country_code: null,
  website: null,
  logo_url: null,
  is_consultancy: false
};

const company = (canEdit: boolean): CompanyRead => ({ ...summary, can_edit: canEdit });

function stubCatalog(routes: Parameters<typeof stubFetch>[0] = {}) {
  return stubFetch({
    'GET /api/proxy/commons/countries': () => json(countriesFixture),
    'GET /api/proxy/companies/industries': () => json([]),
    ...routes
  });
}

describe('CompanyCombobox edit action', () => {
  it('offers to edit a company the caller can edit', () => {
    stubCatalog();
    renderWithQuery(<CompanyCombobox value={company(true)} onChange={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Edit Acme' })).toBeTruthy();
  });

  it('hides the action when the API says the caller cannot edit', () => {
    stubCatalog();
    renderWithQuery(<CompanyCombobox value={company(false)} onChange={() => undefined} />);
    expect(screen.queryByRole('button', { name: 'Edit Acme' })).toBeNull();
  });

  it('hides the action for an embedded company, which carries no can_edit', () => {
    stubCatalog();
    renderWithQuery(<CompanyCombobox value={summary} onChange={() => undefined} />);
    expect(screen.queryByRole('button', { name: 'Edit Acme' })).toBeNull();
  });

  it('hides the action while the field is disabled', () => {
    stubCatalog();
    renderWithQuery(<CompanyCombobox value={company(true)} onChange={() => undefined} disabled />);
    expect(screen.queryByRole('button', { name: 'Edit Acme' })).toBeNull();
  });

  it('shows the server detail when the edit is refused', async () => {
    const detail = 'This company is used by other experiences; only a moderator can edit it';
    stubCatalog({ 'PATCH /api/proxy/companies/7': () => json({ detail }, 403) });
    const toastError = vi.spyOn(toast, 'error');
    const onChange = vi.fn();
    renderWithQuery(<CompanyCombobox value={company(true)} onChange={onChange} />);

    await userEvent.click(screen.getByRole('button', { name: 'Edit Acme' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith(detail));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('hands the saved company back to the form', async () => {
    stubCatalog({
      'PATCH /api/proxy/companies/7': (init) =>
        json({ ...company(true), ...JSON.parse(String(init?.body)) })
    });
    const onChange = vi.fn();
    renderWithQuery(<CompanyCombobox value={company(true)} onChange={onChange} />);

    await userEvent.click(screen.getByRole('button', { name: 'Edit Acme' }));
    const name = await screen.findByLabelText(/Name/);
    await userEvent.clear(name);
    await userEvent.type(name, 'Acme Corp');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ name: 'Acme Corp' }))
    );
  });
});
