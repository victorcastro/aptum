'use client';

import { CertificationFormSheet } from '@/features/certifications/components/certification-form-sheet';
import { AboutSheet, IdentitySheet } from '@/features/cvs/components/about-section';
import { EducationFormSheet } from '@/features/educations/components/education-form-sheet';
import { ExperienceFormSheet } from '@/features/experiences/components/experience-form-sheet';
import { LanguageFormSheet } from '@/features/languages/components/language-form-sheet';
import { ProjectFormSheet } from '@/features/projects/components/project-form-sheet';
import type { CVRead } from '@/lib/api/generated/models';
import type { EntryForm } from '../lib/entry-form';

interface EntryFormSheetProps {
  cv: CVRead;
  form: EntryForm;
  onClose: () => void;
}

export function EntryFormSheet({
  cv,
  form: { section, entryId, focus },
  onClose
}: EntryFormSheetProps) {
  const shared = { focus, onOpenChange: (open: boolean) => !open && onClose() };
  const byId = (row: { id: number }) => row.id === entryId;
  switch (section) {
    case 'header':
      return <IdentitySheet cv={cv} {...shared} />;
    case 'summary':
      return <AboutSheet cv={cv} {...shared} />;
    case 'experience':
      return <ExperienceFormSheet experience={cv.experiences?.find(byId)} {...shared} />;
    case 'projects':
      return <ProjectFormSheet project={cv.projects?.find(byId)} {...shared} />;
    case 'education':
      return <EducationFormSheet education={cv.educations?.find(byId)} {...shared} />;
    case 'certifications':
      return <CertificationFormSheet certification={cv.certifications?.find(byId)} {...shared} />;
    case 'languages':
      return <LanguageFormSheet language={cv.languages?.find(byId)} {...shared} />;
    case 'skills':
      return null;
  }
}
