'use client';

import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { useState } from 'react';

import { Icons } from '@/components/icons';
import { SectionLoadError } from '@/components/section/section-table';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { CvReviewCard } from '@/features/cv-review/components/cv-review-card';
import type { FindingAction } from '@/features/cv-review/components/finding-list';
import { CvGuide } from '@/features/cv-start/components/cv-guide';
import { CvStart } from '@/features/cv-start/components/cv-start';
import { isEmptyCv } from '@/features/cvs/lib/empty-cv';
import { SkillsSheet } from '@/features/skills/components/skills-sheet';
import { useListSkillsGrouped, useReadMyCv } from '@/lib/api/generated/endpoints/cvs/cvs';
import type { CVRead, ReviewFinding, ReviewSection } from '@/lib/api/generated/models';
import { cvExportPath } from '@/lib/cvs/paths';
import { sortExperiences, visibleRows } from '../lib/cv-entries';
import { findingTarget, isListSection, type EntryForm } from '../lib/entry-form';
import { CvActions } from './cv-actions';
import { CvHeader } from './cv-header';
import {
  CertificationEntries,
  EducationEntries,
  ExperienceEntries,
  LanguageEntries,
  SkillEntries
} from './cv-sections';
import { EntryFormSheet } from './entry-form-sheet';
import { ProjectEntries } from './project-entries';
import { ExpandableText, SectionCard } from './section-card';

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

const sectionId = (section: ReviewSection) => `cv-${section}`;

function showSection(section: ReviewSection) {
  const element = document.getElementById(sectionId(section));
  element?.scrollIntoView({ block: 'start' });
  element?.focus({ preventScroll: true });
}

function SkillsSection({ onEdit }: { onEdit: () => void }) {
  const skills = useListSkillsGrouped();
  const groups = skills.data?.groups ?? [];
  return (
    <SectionCard
      id={sectionId('skills')}
      title='Skills'
      icon={Icons.skills}
      onEdit={onEdit}
      isEmpty={!skills.isPending && !skills.error && groups.length === 0}
      emptyText='List the skills you want recruiters to see.'
    >
      {skills.isPending ? (
        <Skeleton className='h-24 w-full' role='status' aria-label='Loading skills' />
      ) : skills.error ? (
        <SectionLoadError error={skills.error} onRetry={() => void skills.refetch()} />
      ) : (
        <SkillEntries groups={groups} />
      )}
    </SectionCard>
  );
}

function AboutCard({ summary, onEdit }: { summary: string | null; onEdit: () => void }) {
  return (
    <Card role='region' aria-label='About'>
      <CardHeader className='flex flex-row items-center justify-between gap-4'>
        <CardTitle className='text-lg'>About</CardTitle>
        {summary && (
          <Button variant='ghost' size='icon' aria-label='Edit about' onClick={onEdit}>
            <Icons.edit />
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {summary ? (
          <ExpandableText text={summary} clamp='long' />
        ) : (
          <div className='flex flex-wrap items-center justify-between gap-3'>
            <p className='text-muted-foreground text-sm'>
              Sum up your experience and what you do best.
            </p>
            <Button variant='outline' size='sm' onClick={onEdit}>
              <Icons.add />
              Add summary
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function CvContent({ cv }: { cv: CVRead }) {
  const [form, setForm] = useState<EntryForm | null>(null);
  const [editing, setEditing] = useQueryState('edit', editParser);
  const experiences = sortExperiences(cv.experiences ?? []);
  const educations = visibleRows(cv.educations);
  const certifications = visibleRows(cv.certifications);
  const projects = cv.projects ?? [];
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
    <div className='mx-auto flex w-full max-w-6xl flex-col gap-4 min-[90rem]:max-w-[95rem]'>
      <CvActions exportHref={cvExportPath(cv.id)} />
      <div className='grid grid-cols-[minmax(0,1fr)] gap-4 min-[90rem]:grid-cols-[minmax(0,1fr)_22rem] min-[90rem]:grid-rows-[auto_1fr]'>
        <CvHeader cv={cv} onEdit={edit('header')} />
        <div className='min-w-0 min-[90rem]:sticky min-[90rem]:top-18 min-[90rem]:col-start-2 min-[90rem]:row-span-2 min-[90rem]:row-start-1 min-[90rem]:self-start'>
          <CvReviewCard cv={cv} actionFor={actionFor} />
        </div>
        <div className='grid min-w-0 items-start gap-4 lg:grid-cols-3'>
          <div className='flex min-w-0 flex-col gap-4 lg:col-span-2'>
            <AboutCard summary={cv.summary} onEdit={edit('summary')} />
            <SectionCard
              id={sectionId('experience')}
              title='Experience'
              icon={Icons.experience}
              isEmpty={experiences.length === 0}
              emptyText='Add the roles you want on your CV.'
              onAdd={edit('experience')}
            >
              <ExperienceEntries experiences={experiences} />
            </SectionCard>
            <SectionCard
              id={sectionId('projects')}
              title='Projects'
              icon={Icons.workspace}
              isEmpty={visibleRows(projects).length === 0}
              emptyText='Show projects you built or contributed to.'
              onAdd={edit('projects')}
              addLabel='Add project'
            >
              <ProjectEntries projects={projects} />
            </SectionCard>
          </div>
          <div className='flex min-w-0 flex-col gap-4'>
            <SkillsSection onEdit={edit('skills')} />
            <SectionCard
              id={sectionId('education')}
              title='Education'
              icon={Icons.education}
              isEmpty={educations.length === 0}
              emptyText='Add your degrees and studies.'
              onAdd={edit('education')}
            >
              <EducationEntries educations={educations} />
            </SectionCard>
            <SectionCard
              id={sectionId('certifications')}
              title='Certifications'
              icon={Icons.certification}
              isEmpty={certifications.length === 0}
              emptyText='Add certifications that back up your skills.'
              onAdd={edit('certifications')}
              addLabel='Add certification'
            >
              <CertificationEntries certifications={certifications} />
            </SectionCard>
            <SectionCard
              id={sectionId('languages')}
              title='Languages'
              icon={Icons.languages}
              isEmpty={languages.length === 0}
              emptyText='Add the languages you speak.'
              onAdd={edit('languages')}
              addLabel='Add language'
            >
              <LanguageEntries languages={languages} />
            </SectionCard>
          </div>
        </div>
      </div>
      {form && <EntryFormSheet cv={cv} form={form} onClose={() => setForm(null)} />}
      <SkillsSheet
        open={editing === 'skills'}
        onOpenChange={(isOpen) => void setEditing(isOpen ? 'skills' : null)}
      />
    </div>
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
