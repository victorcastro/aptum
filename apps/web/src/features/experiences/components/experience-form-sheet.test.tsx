import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { EducationFormSheet } from '@/features/educations/components/education-form-sheet';
import { SkillFormDialog } from '@/features/skills/components/skill-form-dialog';
import { stubFetch } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { ExperienceFormSheet } from './experience-form-sheet';

describe('ExperienceFormSheet', () => {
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
});
