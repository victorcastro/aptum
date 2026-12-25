import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CvProfileView } from '@/features/cv-profile/components/cv-profile-view';
import type { ProfileRead } from '@/lib/api/generated/models';
import { countriesFixture, emptyProfileFixture } from '@/test/fixtures';
import { json, renderWithQuery, stubFetch } from '@/test/utils';

const flags = vi.hoisted(() => ({ cvImport: true }));
vi.mock('@/config/features', () => ({ features: flags }));

const company = {
  id: 7,
  name: 'Comercial Ejemplo',
  industry: null,
  city: null,
  country_code: null,
  website: null,
  logo_url: null,
  is_consultancy: false
};

const bodyOf = (init: RequestInit | undefined) => JSON.parse(String(init?.body));

function setup({ searchParams = '', failSave = false } = {}) {
  let profile: ProfileRead = emptyProfileFixture;
  const fetchMock = stubFetch({
    'GET /api/proxy/profile/me': () => json(profile),
    'PATCH /api/proxy/profile/me': (init) => {
      if (failSave) return json({ detail: 'Try again later' }, 500);
      profile = { ...profile, ...bodyOf(init) };
      return json(profile);
    },
    'POST /api/proxy/profile/me/experiences': (init) => {
      const experience = { ...bodyOf(init), id: 1, employer: company, client: null };
      profile = { ...profile, experiences: [experience] };
      return json(experience, 201);
    },
    'PATCH /api/proxy/profile/me/experiences/1': (init) => {
      const experience = { ...profile.experiences![0], ...bodyOf(init) };
      profile = { ...profile, experiences: [experience] };
      return json(experience);
    },
    'POST /api/proxy/profile/me/educations': (init) => {
      const education = { ...bodyOf(init), id: 1, degree: { id: 3, name: 'Bachelor' } };
      profile = { ...profile, educations: [education] };
      return json(education, 201);
    },
    'GET /api/proxy/profile/me/skills/grouped': () => json({ total: 0, groups: [] }),
    'GET /api/proxy/profile/me/skill-categories': () => json([]),
    'GET /api/proxy/commons/countries': () => json(countriesFixture),
    'GET /api/proxy/commons/degrees': () =>
      json([{ heading: 'University', options: [{ id: 3, name: 'Bachelor' }] }]),
    'GET /api/proxy/companies': () => json([company])
  });
  renderWithQuery(<CvProfileView />, searchParams);
  const requests = (method: string) =>
    fetchMock.mock.calls.filter(([, init]) => init?.method === method);
  return { user: userEvent.setup(), requests };
}

const button = (name: string | RegExp) => screen.findByRole('button', { name });
const step = (name: string) => screen.findByRole('heading', { name });
const fullView = () => screen.findByRole('region', { name: 'Complete your CV' });

describe('empty CV', () => {
  beforeEach(() => {
    flags.cvImport = true;
  });

  it('offers two ways to start and hides the rest', async () => {
    setup();

    expect(await button('Import your CV')).toBeTruthy();
    expect(await button('Enter it manually')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Export CV' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit header' })).toBeNull();
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('opens the import and returns to the options', async () => {
    const { user } = setup();

    await user.click(await button('Import your CV'));
    expect(await screen.findByRole('dialog', { name: 'Import your current CV' })).toBeTruthy();
    await user.click(await button('Cancel'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await button('Enter it manually')).toBeTruthy();
  });

  it('offers only the manual way while the import is off', async () => {
    flags.cvImport = false;
    setup();

    expect(await button('Enter it manually')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Import your CV' })).toBeNull();
  });

  it('opens the skills panel from a link', async () => {
    setup({ searchParams: '?edit=skills' });
    expect(await screen.findByRole('dialog', { name: 'Skills' })).toBeTruthy();
  });

  it('shows the full CV after skipping every step, without saving', async () => {
    const { user, requests } = setup();

    await user.click(await button('Enter it manually'));
    expect(document.activeElement).toBe(await step('About you'));
    await user.click(await button('Skip'));
    await step('Your latest experience');
    await user.click(await button('Skip'));
    await step('Your education');
    await user.click(await button('Skip'));

    expect(await fullView()).toBeTruthy();
    expect(requests('PATCH')).toHaveLength(0);
    expect(requests('POST')).toHaveLength(0);
  });

  it('returns to the options from the first step', async () => {
    const { user } = setup();

    await user.click(await button('Enter it manually'));
    await user.click(await button('Back'));
    expect(await button('Import your CV')).toBeTruthy();
  });

  it('stays on the step when saving fails', async () => {
    const { user, requests } = setup({ failSave: true });

    await user.click(await button('Enter it manually'));
    await user.type(await screen.findByLabelText('Headline'), 'Analyst');
    await user.click(await button('Continue'));

    await waitFor(() => expect(requests('PATCH')).toHaveLength(1));
    await waitFor(async () =>
      expect(((await button('Continue')) as HTMLButtonElement).disabled).toBe(false)
    );
    expect((screen.getByLabelText('Headline') as HTMLInputElement).value).toBe('Analyst');
  });

  it('saves the three steps and updates a step visited again', async () => {
    const { user, requests } = setup();

    await user.click(await button('Enter it manually'));
    await user.type(await screen.findByLabelText('Headline'), 'Analyst');
    await user.click(await button('Continue'));

    await step('Your latest experience');
    await user.type(screen.getByRole('textbox', { name: /Position/ }), 'Analyst');
    await user.click(await button(/^Employer/));
    await user.click(await screen.findByRole('option', { name: /Comercial Ejemplo/ }));
    await user.click(await button(/^Start/));
    await user.click(await button(/^Jan/));
    await user.click(screen.getByRole('checkbox', { name: 'I currently work here' }));
    await user.click(await button('Continue'));

    await step('Your education');
    await user.click(await button('Back'));
    await step('Your latest experience');
    const position = screen.getByRole<HTMLInputElement>('textbox', { name: /Position/ });
    expect(position.value).toBe('Analyst');
    await user.type(position, ' II');
    await user.click(await button('Continue'));

    await step('Your education');
    await user.type(screen.getByRole('textbox', { name: /Institution/ }), 'Universidad de Ejemplo');
    await user.click(await button(/^Degree/));
    await user.click(await screen.findByRole('option', { name: 'Bachelor' }));
    await user.click(await button('Finish'));

    expect(await fullView()).toBeTruthy();
    expect(await screen.findByRole('link', { name: 'Export CV' })).toBeTruthy();
    expect(await screen.findByText('Universidad de Ejemplo')).toBeTruthy();
    expect(requests('POST').map(([url]) => url)).toEqual([
      '/api/proxy/profile/me/experiences',
      '/api/proxy/profile/me/educations'
    ]);
    expect(requests('PATCH').map(([, init]) => bodyOf(init))).toEqual([
      {
        first_name: 'Jane',
        last_name: 'Example',
        headline: 'Analyst',
        contact_email: null
      },
      { position: 'Analyst II' }
    ]);
  }, 15000);
});
