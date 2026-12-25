import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { describe, expect, it } from 'vitest';

import TailorPage from '@/app/dashboard/tailor/page';
import { navGroups } from '@/config/nav-config';
import { TailorCv } from '@/features/ats/components/tailor-cv';
import { CvProfileView } from '@/features/cv-profile/components/cv-profile-view';
import { EducationFormSheet } from '@/features/educations/components/education-form-sheet';
import { ExperienceFormSheet } from '@/features/experiences/components/experience-form-sheet';
import { SkillFormDialog } from '@/features/skills/components/skill-form-dialog';
import { SkillList } from '@/features/skills/components/skill-list';
import { countriesFixture, profileFixture } from './fixtures';
import { json, renderWithQuery, stubFetch } from './utils';

describe('ATS CV features without any environment variable', () => {
  it('no NEXT_PUBLIC_ATS_* variable is set', () => {
    expect(Object.keys(process.env).filter((name) => name.startsWith('NEXT_PUBLIC_ATS'))).toEqual(
      []
    );
  });

  it('keeps the Tailor CV page out of the navigation but renders it', () => {
    const urls = navGroups.flatMap((group) => group.items.map((item) => item.url));
    expect(urls).not.toContain('/dashboard/tailor');
    expect(() => TailorPage()).not.toThrow();
  });

  it('renders the Tailor CV screen', () => {
    stubFetch({});
    renderWithQuery(<TailorCv />);
    expect(screen.getByLabelText('Job description')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Analyze/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Download ATS PDF/ })).toBeTruthy();
  });

  it('shows the profile link and work authorization fields', async () => {
    stubFetch({
      'GET /api/proxy/profile/me': () => json(profileFixture),
      'GET /api/proxy/profile/me/skills/grouped': () => json({ total: 0, groups: [] }),
      'GET /api/proxy/commons/countries': () => json(countriesFixture)
    });
    renderWithQuery(<CvProfileView />);

    await userEvent.click(await screen.findByRole('button', { name: 'Edit profile' }));
    for (const label of ['LinkedIn', 'GitHub', 'Portfolio']) {
      expect(screen.getByLabelText(label)).toBeTruthy();
    }
    await userEvent.click(screen.getByRole('tab', { name: 'Availability' }));
    expect(screen.getByRole('button', { name: 'Relocation' })).toBeTruthy();
    expect(screen.queryByLabelText('English level')).toBeNull();
  });

  it('shows the experience area, education years and skill category fields', () => {
    stubFetch({});
    const experience = renderWithQuery(<ExperienceFormSheet onOpenChange={() => {}} />);
    expect(screen.getByText('Area')).toBeTruthy();
    experience.unmount();

    const education = renderWithQuery(<EducationFormSheet onOpenChange={() => {}} />);
    expect(screen.getByLabelText('Start year')).toBeTruthy();
    expect(screen.getByLabelText('End year')).toBeTruthy();
    education.unmount();

    renderWithQuery(<SkillFormDialog onOpenChange={() => {}} />);
    expect(screen.getByText('Category')).toBeTruthy();
  });

  it('groups the skills page by category', async () => {
    stubFetch({
      'GET /api/proxy/profile/me/skills/grouped': () =>
        json({
          total: 1,
          groups: [
            {
              category: 'Backend',
              skills: [{ id: 7, skill_id: 107, name: 'FastAPI' }]
            }
          ]
        })
    });
    renderWithQuery(
      <NuqsTestingAdapter>
        <SkillList />
      </NuqsTestingAdapter>
    );

    expect(await screen.findByText('FastAPI')).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Category of FastAPI' })).toBeNull();
  });
});
