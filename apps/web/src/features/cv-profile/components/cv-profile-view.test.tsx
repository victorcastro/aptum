import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type { CompanySummary, ExperienceRead, ProfileRead } from '@/lib/api/generated/models';
import {
  countriesFixture,
  languageLevelsFixture,
  languagesFixture,
  profileFixture
} from '@/test/fixtures';
import { json, renderWithQuery, stubFetch } from '@/test/utils';
import { CvProfileView } from './cv-profile-view';

const company = (id: number, name: string): CompanySummary => ({
  id,
  name,
  industry: null,
  city: null,
  country_code: null,
  website: null,
  logo_url: null,
  is_consultancy: false
});

const experience = (
  id: number,
  position: string,
  start_date: string,
  overrides: Partial<ExperienceRead> = {}
): ExperienceRead => ({
  id,
  position,
  employer: company(id, `Company ${id}`),
  client: null,
  employment_type: null,
  work_mode: null,
  location_city: null,
  location_country_code: null,
  start_date,
  end_date: '2020-12',
  is_current: false,
  is_active: true,
  description: null,
  ...overrides
});

const fullProfile: ProfileRead = {
  ...profileFixture,
  links: [
    { kind: 'github', label: 'GitHub', url: 'https://github.com/jane-example', visible: true },
    { kind: 'linkedin', label: 'LinkedIn', url: 'https://linkedin.com/in/jane', visible: false }
  ],
  summary: 'Builds reliable APIs.',
  experiences: [
    experience(1, 'Junior Developer', '2016-01'),
    experience(2, 'Staff Engineer', '2021-03', { is_current: true, end_date: null }),
    experience(3, 'Hidden Role', '2019-01', { is_active: false })
  ],
  educations: [
    {
      id: 1,
      institution: 'University of Toronto',
      degree_id: 1,
      degree: { id: 1, name: 'BSc' },
      field_of_study: 'Computer Science',
      start_year: 2010,
      end_year: 2014,
      is_active: true
    }
  ],
  certifications: [
    {
      id: 1,
      name: 'Hidden Cert',
      issuing_organization: 'AWS',
      issue_date: null,
      expiration_date: null,
      credential_id: null,
      credential_url: null,
      show_credential_url: true,
      is_active: false
    }
  ],
  languages: [
    { id: 1, language_code: 'es', language_name: 'Spanish', proficiency: 'Native', is_active: true }
  ]
};

function setup(
  profile: ProfileRead,
  groups = [{ category: 'Backend', skills: [] }],
  searchParams = ''
) {
  stubFetch({
    'GET /api/proxy/profile/me': () => json(profile),
    'GET /api/proxy/profile/me/skills/grouped': () =>
      json({
        total: 1,
        groups: groups.map((group) => ({
          ...group,
          skills: [{ id: 1, skill_id: 9, name: 'Python' }]
        }))
      }),
    'GET /api/proxy/profile/me/skill-categories': () => json([]),
    'GET /api/proxy/commons/countries': () => json(countriesFixture),
    'GET /api/proxy/commons/languages': () => json(languagesFixture),
    'GET /api/proxy/commons/language-levels': () => json(languageLevelsFixture)
  });
  renderWithQuery(<CvProfileView />, searchParams);
}

const tab = (name: string) => screen.getByRole('tab', { name });

const section = (name: string) => screen.getByRole('region', { name });

describe('CV profile view', () => {
  it('links to the export page of this CV', async () => {
    setup(fullProfile);

    const link = await screen.findByRole('link', { name: 'Export CV' });
    expect(link.getAttribute('href')).toBe(`/dashboard/cv/${fullProfile.id}/export`);
  });

  it('shows the header and every section of the CV', async () => {
    setup(fullProfile);

    expect(await screen.findByRole('heading', { name: 'Jane Example' })).toBeTruthy();
    expect(screen.getByText('Backend Engineer')).toBeTruthy();
    expect(screen.getByText('Builds reliable APIs.')).toBeTruthy();
    expect(within(section('Education')).getByText('University of Toronto')).toBeTruthy();
    expect(within(section('Education')).getByText(/2010 – 2014/)).toBeTruthy();
    expect(await within(section('Languages')).findByText('Spanish')).toBeTruthy();
    expect(await within(section('Languages')).findByText('Native')).toBeTruthy();
    expect(await within(section('Skills')).findByText('Python')).toBeTruthy();
    expect(within(section('Skills')).queryByText(/Expert|yrs/)).toBeNull();
    expect(screen.queryByRole('link', { name: /linkedin/i })).toBeNull();
    expect(screen.getByRole('link', { name: 'github.com/jane-example' }).getAttribute('href')).toBe(
      'https://github.com/jane-example'
    );
  });

  it('orders experience with the current role first and shows hidden roles collapsed until expanded', async () => {
    setup(fullProfile);

    await screen.findByRole('heading', { name: 'Jane Example' });
    const roles = within(section('Experience'))
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent);
    expect(roles).toEqual(['Staff Engineer', 'Junior Developer']);
    const experience = within(section('Experience'));
    expect(experience.getByText('Hidden Role')).toBeTruthy();
    expect(experience.getAllByText('Hidden')).toHaveLength(1);
    await userEvent.setup().click(experience.getByRole('button', { name: 'Expand Hidden Role' }));
    expect(experience.getByRole('heading', { name: 'Hidden Role' })).toBeTruthy();
    expect(experience.getByRole('button', { name: 'Collapse Hidden Role' })).toBeTruthy();
    expect(screen.queryByText('Hidden Cert')).toBeNull();
    expect(within(section('Certifications')).getByRole('button', { name: /Add certifications/ }));
  });

  it('lists the technologies of an experience under its responsibilities', async () => {
    setup({
      ...fullProfile,
      experiences: [
        experience(1, 'Staff Engineer', '2021-03', {
          skills: [
            { id: 1, name: 'Python', slug: 'python' },
            { id: 2, name: 'FastAPI', slug: 'fastapi' }
          ]
        }),
        experience(2, 'Junior Developer', '2016-01')
      ]
    });

    await screen.findByRole('heading', { name: 'Jane Example' });
    const technologies = within(section('Experience')).getAllByText(/Technologies:/);
    expect(technologies).toHaveLength(1);
    expect(technologies[0].parentElement?.textContent).toContain('Python, FastAPI');
  });

  it('manages the skills in a panel, without leaving the page', async () => {
    const user = userEvent.setup();
    setup(fullProfile);

    await user.click(await screen.findByRole('button', { name: 'Edit skills' }));
    const panel = within(await screen.findByRole('dialog', { name: 'Skills' }));
    expect(await panel.findByRole('button', { name: 'Reorder Python' })).toBeTruthy();
    expect(panel.getByRole('button', { name: 'Add category' })).toBeTruthy();

    const handle = panel.getByRole('button', { name: 'Reorder Python' });
    handle.focus();
    await user.keyboard(' ');
    await waitFor(() => expect(handle.getAttribute('aria-pressed')).toBe('true'));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(handle.getAttribute('aria-pressed')).not.toBe('true'));
    expect(screen.getByRole('dialog', { name: 'Skills' })).toBeTruthy();

    await user.click(panel.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Skills' })).toBeNull());
  });

  it('opens the skills panel from a link', async () => {
    setup(fullProfile, undefined, '?edit=skills');
    expect(await screen.findByRole('dialog', { name: 'Skills' })).toBeTruthy();
  });

  it('opens the profile, about and language forms from the CV without leaving the page', async () => {
    const user = userEvent.setup();
    setup(fullProfile);

    await screen.findByRole('heading', { name: 'Jane Example' });
    await user.click(screen.getByRole('button', { name: 'Edit header' }));
    expect(await screen.findByLabelText('Headline')).toBeTruthy();
    expect(screen.queryByText('About', { selector: 'label' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Close' }));

    await user.click(screen.getByRole('button', { name: 'Edit about' }));
    expect(await screen.findByText('About', { selector: 'label' })).toBeTruthy();
    expect(screen.queryByLabelText('Headline')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Close' }));

    await user.click(screen.getByRole('button', { name: 'Add languages entry' }));
    expect(await screen.findByRole('heading', { name: 'Add language' })).toBeTruthy();
  });

  it('offers to add content in empty sections', async () => {
    setup(profileFixture, []);

    await screen.findByRole('heading', { name: 'Jane Example' });
    expect(
      within(section('Experience')).getByRole('button', { name: /Add experience/ })
    ).toBeTruthy();
    expect(
      await within(section('Skills')).findByRole('button', { name: /Add skills/ })
    ).toBeTruthy();
  });

  it('lists what the CV lacks and opens the form that fixes it', async () => {
    const user = userEvent.setup();
    setup(profileFixture, []);

    const card = within(await screen.findByRole('region', { name: 'Complete your CV' }));
    expect(card.getByText('2 of 9 done')).toBeTruthy();
    await user.click(card.getByRole('button', { name: 'At least 5 skills' }));
    const skills = within(await screen.findByRole('dialog', { name: 'Skills' }));
    await user.click(skills.getByRole('button', { name: 'Close' }));
    await user.click(card.getByRole('button', { name: 'Professional summary' }));
    expect(await screen.findByText('About', { selector: 'label' })).toBeTruthy();
  });

  it('splits the experience form into tabs and opens the one with an error on save', async () => {
    const user = userEvent.setup();
    setup(fullProfile);

    await user.click(await screen.findByRole('button', { name: 'Add experience entry' }));
    expect((await screen.findByRole('tab', { name: 'Experience' })).ariaSelected).toBe('true');
    const position = screen.getByRole('textbox', { name: /Position/ });
    await waitFor(() => expect(document.activeElement).toBe(position));
    await user.type(position, 'Tech Lead');

    await user.click(tab('Description'));
    await waitFor(() => expect(screen.queryByRole('textbox', { name: /Position/ })).toBeNull());

    await user.click(screen.getByRole('button', { name: 'Add experience' }));
    await waitFor(() => expect(tab('Experience (has errors)').ariaSelected).toBe('true'));
    expect(screen.queryByRole('tab', { name: /Dates and location/ })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'City' })).toBeTruthy();
    expect(tab('Description')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: /Technologies/ })).toBeNull();
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: /Position/ }).value).toBe(
      'Tech Lead'
    );
    expect(document.activeElement?.getAttribute('aria-invalid')).toBe('true');
  });

  it('opens the profile form on the tab of the pending check', async () => {
    const user = userEvent.setup();
    setup(profileFixture, []);

    await user.click(await screen.findByRole('button', { name: 'LinkedIn URL' }));
    expect((await screen.findByRole('tab', { name: 'Links' })).ariaSelected).toBe('true');
    expect(screen.getByRole('textbox', { name: 'LinkedIn' })).toBeTruthy();
  });

  it('edits and deletes a language from the CV', async () => {
    const user = userEvent.setup();
    setup(fullProfile);

    await user.click(await screen.findByRole('button', { name: 'Open actions for Spanish' }));
    expect(await screen.findByRole('menuitem', { name: /Delete/ })).toBeTruthy();
    await user.click(screen.getByRole('menuitem', { name: /Edit/ }));
    expect(await screen.findByRole('heading', { name: 'Edit language' })).toBeTruthy();
  });

  it('opens the experience form from the CV to add, edit and delete without leaving the page', async () => {
    const user = userEvent.setup();
    setup(fullProfile);

    await screen.findByRole('heading', { name: 'Jane Example' });
    await user.click(screen.getByRole('button', { name: 'Add experience entry' }));
    expect(await screen.findByRole('heading', { name: 'Add experience' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close' }));

    await user.click(
      screen.getByRole('button', { name: 'Open actions for Staff Engineer at Company 2' })
    );
    await user.click(await screen.findByRole('menuitem', { name: /Edit/ }));
    expect(await screen.findByRole('heading', { name: 'Edit experience' })).toBeTruthy();
  });

  it.each([
    [
      'Education',
      'Add education entry',
      'Add education',
      'Open actions for BSc at University of Toronto',
      'Edit education'
    ],
    ['Projects', 'Add projects entry', 'Add project', 'Open actions for Aptum', 'Edit project'],
    [
      'Certifications',
      'Add certifications entry',
      'Add certification',
      'Open actions for AWS SAA',
      'Edit certification'
    ]
  ])(
    'adds and edits %s from the CV',
    async (_name, addButton, addTitle, actionsButton, editTitle) => {
      const user = userEvent.setup();
      setup({
        ...fullProfile,
        projects: [
          {
            id: 1,
            name: 'Aptum',
            url: null,
            show_url: true,
            description: null,
            start_date: null,
            end_date: null,
            is_active: true
          }
        ],
        certifications: [
          {
            id: 1,
            name: 'AWS SAA',
            issuing_organization: 'AWS',
            issue_date: null,
            expiration_date: null,
            credential_id: null,
            credential_url: null,
            show_credential_url: true,
            is_active: true
          }
        ]
      });

      await screen.findByRole('heading', { name: 'Jane Example' });
      await user.click(screen.getByRole('button', { name: addButton }));
      expect(await screen.findByRole('heading', { name: addTitle })).toBeTruthy();
      await user.click(screen.getByRole('button', { name: 'Close' }));

      await user.click(screen.getByRole('button', { name: actionsButton }));
      await user.click(await screen.findByRole('menuitem', { name: /Edit/ }));
      expect(await screen.findByRole('heading', { name: editTitle })).toBeTruthy();
    }
  );
});
