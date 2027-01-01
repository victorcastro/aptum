'use client';

import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { useState } from 'react';

import { SectionLoadError } from '@/components/section/section-table';
import { Skeleton } from '@/components/ui/skeleton';
import { CvReviewCard } from '@/features/cv-review/components/cv-review-card';
import { CvReviewProvider } from '@/features/cv-review/components/cv-review-provider';
import type { FindingAction } from '@/features/cv-review/components/finding-list';
import { CvGuide } from '@/features/cv-start/components/cv-guide';
import { CvStart } from '@/features/cv-start/components/cv-start';
import { isEmptyCv } from '@/features/cvs/lib/empty-cv';
import { SkillsSheet } from '@/features/skills/components/skills-sheet';
import { useReadMyCv } from '@/lib/api/generated/endpoints/cvs/cvs';
import type { CVRead, ReviewFinding, ReviewSection } from '@/lib/api/generated/models';
import { cvExportPath } from '@/lib/cvs/paths';
import { sortExperiences, visibleRows } from '../lib/cv-entries';
import { findingTarget, isListSection, type EntryForm } from '../lib/entry-form';
import { sectionId } from '../lib/section-id';
import { AboutCard } from './about-card';
import { CertificationsSection } from './certifications-section';
import { CvActions } from './cv-actions';
import { CvHeader } from './cv-header';
import { EducationSection } from './education-section';
import { EntryFormSheet } from './entry-form-sheet';
import { ExperienceSection } from './experience-section';
import { LanguagesSection } from './languages-section';
import { ProjectsSection } from './projects-section';
import { SkillsSection } from './skills-section';

const editParser = parseAsStringLiteral(['skills']).withOptions({ history: 'push' });

function CvSkeleton() {
  return (
    <div
      className='mx-auto flex w-full max-w-6xl flex-col gap-4 min-[90rem]:max-w-[95rem] min-[90rem]:pr-[23rem]'
      role='status'
      aria-label='Loading CV'
    >
      <Skeleton className='h-44 w-full rounded-xl' />
      <div className='grid items-start gap-4 lg:grid-cols-3'>
        <div className='flex flex-col gap-4 lg:col-span-2'>
          <Skeleton className='h-40 w-full rounded-xl' />
          <Skeleton className='h-96 w-full rounded-xl' />
        </div>
        <div className='flex flex-col gap-4'>
          <Skeleton className='h-40 w-full rounded-xl' />
          <Skeleton className='h-56 w-full rounded-xl' />
        </div>
      </div>
    </div>
  );
}

function showSection(section: ReviewSection) {
  const element = document.getElementById(sectionId(section));
  element?.scrollIntoView({ block: 'start' });
  element?.focus({ preventScroll: true });
}

function CvContent({ cv }: { cv: CVRead }) {
  const [form, setForm] = useState<EntryForm | null>(null);
  const [editing, setEditing] = useQueryState('edit', editParser);
  const experiences = sortExperiences(cv.experiences ?? []);
  const educations = visibleRows(cv.educations);
  const certifications = visibleRows(cv.certifications);
  const languages = visibleRows(cv.languages);

  const open = (next: EntryForm) =>
    next.section === 'skills' ? void setEditing('skills') : setForm(next);
  const edit = (section: ReviewSection) => () => open({ section });

  const actionFor = (finding: ReviewFinding): FindingAction | null => {
    const target = findingTarget(cv, finding);
    if (!target) return null;
    if ('section' in target) {
      return { label: 'Show', open: () => showSection(target.section) };
    }
    const isNew = isListSection(target.form.section) && target.form.entryId === undefined;
    return { label: isNew ? 'Add' : 'Edit', open: () => open(target.form) };
  };

  return (
    <CvReviewProvider cv={cv} actionFor={actionFor}>
      <div className='mx-auto flex w-full max-w-6xl flex-col gap-4 min-[90rem]:max-w-[95rem]'>
        <CvActions exportHref={cvExportPath(cv.id)} />
        <div className='grid grid-cols-[minmax(0,1fr)] gap-4 min-[90rem]:grid-cols-[minmax(0,1fr)_22rem] min-[90rem]:grid-rows-[auto_1fr]'>
          <div className='min-w-0 min-[90rem]:sticky min-[90rem]:top-18 min-[90rem]:col-start-2 min-[90rem]:row-span-2 min-[90rem]:row-start-1 min-[90rem]:self-start'>
            <CvReviewCard />
          </div>
          <CvHeader cv={cv} onEdit={edit('header')} />
          <div className='grid min-w-0 items-start gap-4 lg:grid-cols-3'>
            <div className='flex min-w-0 flex-col gap-4 lg:col-span-2'>
              <AboutCard summary={cv.summary} onEdit={edit('summary')} />
              <ExperienceSection experiences={experiences} onAdd={edit('experience')} />
              <ProjectsSection projects={cv.projects ?? []} onAdd={edit('projects')} />
            </div>
            <div className='flex min-w-0 flex-col gap-4'>
              <SkillsSection onEdit={edit('skills')} />
              <EducationSection educations={educations} onAdd={edit('education')} />
              <CertificationsSection
                certifications={certifications}
                onAdd={edit('certifications')}
              />
              <LanguagesSection languages={languages} onAdd={edit('languages')} />
            </div>
          </div>
        </div>
        {form && <EntryFormSheet cv={cv} form={form} onClose={() => setForm(null)} />}
        <SkillsSheet
          open={editing === 'skills'}
          onOpenChange={(isOpen) => void setEditing(isOpen ? 'skills' : null)}
        />
      </div>
    </CvReviewProvider>
  );
}

type CvStage = 'start' | 'guide' | 'full';

function CvEditor({ cv }: { cv: CVRead }) {
  const [editing] = useQueryState('edit', editParser);
  const [stage, setStage] = useState<CvStage>(() => (isEmptyCv(cv) && !editing ? 'start' : 'full'));

  if (!editing && stage === 'guide') {
    return <CvGuide cv={cv} onLeave={() => setStage('start')} onFinish={() => setStage('full')} />;
  }
  if (!editing && stage === 'start' && isEmptyCv(cv)) {
    return <CvStart cv={cv} onManual={() => setStage('guide')} />;
  }
  return <CvContent cv={cv} />;
}

export function CvEditorView() {
  const { data: cv, isPending, error, refetch } = useReadMyCv();

  if (isPending) return <CvSkeleton />;
  if (error || !cv) {
    return <SectionLoadError error={error} onRetry={() => void refetch()} />;
  }

  return <CvEditor key={cv.id} cv={cv} />;
}
