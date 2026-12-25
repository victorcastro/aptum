'use client';

import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { useState } from 'react';

import { Icons } from '@/components/icons';
import { SectionLoadError } from '@/components/section/section-table';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { features } from '@/config/features';
import { CertificationFormSheet } from '@/features/certifications/components/certification-form-sheet';
import { ImportCvDialog } from '@/features/cv-import/components/import-cv-dialog';
import { CvGuide } from '@/features/cv-start/components/cv-guide';
import { CvStart } from '@/features/cv-start/components/cv-start';
import { EducationFormSheet } from '@/features/educations/components/education-form-sheet';
import { ExperienceFormSheet } from '@/features/experiences/components/experience-form-sheet';
import { LanguageFormSheet } from '@/features/languages/components/language-form-sheet';
import {
  AboutSheet,
  IdentitySheet,
  type IdentitySection
} from '@/features/profile/components/about-section';
import { ProjectFormSheet } from '@/features/projects/components/project-form-sheet';
import { SkillsSheet } from '@/features/skills/components/skills-sheet';
import {
  useListSkillsGrouped,
  useReadMyProfile
} from '@/lib/api/generated/endpoints/profile/profile';
import type { ProfileRead, ProfileSkillGroup } from '@/lib/api/generated/models';
import { cvExportPath } from '@/lib/profile/paths';
import { buildDiagnosticMock } from '../lib/cv-diagnostic-mock';
import {
  diagnoseCv,
  forSection,
  SECTION_LABELS,
  type Diagnostic,
  type DiagnosticSection
} from '../lib/cv-diagnostics';
import type { CompletenessTarget } from '../lib/completeness';
import { sortExperiences, visibleRows } from '../lib/cv-profile';
import { isEmptyCv } from '../lib/empty-cv';
import { CvActions } from './cv-actions';
import { CompletenessCard } from './completeness-card';
import {
  CertificationEntries,
  EducationEntries,
  ExperienceEntries,
  LanguageEntries,
  ProjectEntries,
  SkillEntries
} from './cv-sections';
import { DiagnosticBubble, DiagnosticPanel, sectionAnchor } from './diagnostic-panel';
import { ProfileHeader } from './profile-header';
import { ExpandableText, ProfileSection } from './profile-section';

const EXPERIENCE_ID = 'experience';

const editParser = parseAsStringLiteral(['skills']).withOptions({ history: 'push' });

function CvProfileSkeleton() {
  return (
    <div
      className='mx-auto flex w-full max-w-6xl flex-col gap-4'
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

function SkillsCard({
  isEmpty,
  onEdit,
  extra,
  children
}: {
  isEmpty: boolean;
  onEdit?: () => void;
  extra: SectionExtra;
  children: React.ReactNode;
}) {
  return (
    <ProfileSection
      title='Skills'
      icon={Icons.skills}
      onEdit={onEdit}
      isEmpty={isEmpty}
      emptyText='List the skills you want recruiters to see.'
      {...extra}
    >
      {children}
    </ProfileSection>
  );
}

function SkillsSection({ onEdit, extra }: { onEdit?: () => void; extra: SectionExtra }) {
  const skills = useListSkillsGrouped();
  const groups = skills.data?.groups ?? [];
  return (
    <SkillsCard
      isEmpty={!skills.isPending && !skills.error && groups.length === 0}
      onEdit={onEdit}
      extra={extra}
    >
      {skills.isPending ? (
        <Skeleton className='h-24 w-full' role='status' aria-label='Loading skills' />
      ) : skills.error ? (
        <SectionLoadError error={skills.error} onRetry={() => void skills.refetch()} />
      ) : (
        <SkillEntries groups={groups} />
      )}
    </SkillsCard>
  );
}

interface SectionExtra {
  id?: string;
  diagnostic?: React.ReactNode;
}

function CvProfileContent({
  profile,
  diagnostics,
  skillGroups,
  editable = false
}: {
  profile: ProfileRead;
  diagnostics?: Diagnostic[];
  skillGroups?: ProfileSkillGroup[];
  editable?: boolean;
}) {
  const [addingExperience, setAddingExperience] = useState(false);
  const [addingProject, setAddingProject] = useState(false);
  const [addingEducation, setAddingEducation] = useState(false);
  const [addingCertification, setAddingCertification] = useState(false);
  const [addingLanguage, setAddingLanguage] = useState(false);
  const [editingAbout, setEditingAbout] = useState(false);
  const [editingIdentity, setEditingIdentity] = useState<IdentitySection | null>(null);
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useQueryState('edit', editParser);
  const editSkills = () => void setEditing('skills');
  const extraFor = (section: DiagnosticSection): SectionExtra =>
    diagnostics
      ? {
          id: sectionAnchor(section),
          diagnostic: (
            <DiagnosticBubble
              diagnostics={forSection(diagnostics, section).filter((item) => !item.entryIds)}
              title={SECTION_LABELS[section]}
            />
          )
        }
      : {};

  const rowBadgeFor = (section: DiagnosticSection) =>
    diagnostics
      ? (id: number) => (
          <DiagnosticBubble
            compact
            diagnostics={forSection(diagnostics, section).filter((item) =>
              item.entryIds?.includes(id)
            )}
            title='Needs review'
          />
        )
      : undefined;

  const experiences = sortExperiences(
    editable ? (profile.experiences ?? []) : visibleRows(profile.experiences)
  );
  const educations = visibleRows(profile.educations);
  const certifications = visibleRows(profile.certifications);
  const projects = visibleRows(profile.projects);
  const languages = visibleRows(profile.languages);
  const profileExtra = extraFor('profile');
  const flattenedSkills = skillGroups?.flatMap((group) => group.skills) ?? [];

  const header = (
    <>
      {editable && (
        <CvActions
          exportHref={cvExportPath(profile.id)}
          onImport={features.cvImport ? () => setImporting(true) : undefined}
        />
      )}
      <ProfileHeader
        profile={profile}
        onEdit={editable ? () => setEditingIdentity('identity') : undefined}
      />
      {importing && <ImportCvDialog profile={profile} onClose={() => setImporting(false)} />}
      {editingIdentity && (
        <IdentitySheet
          profile={profile}
          section={editingIdentity}
          onOpenChange={(open) => !open && setEditingIdentity(null)}
        />
      )}
    </>
  );

  const about = (
    <>
      <Card role='region' aria-label='About' id={profileExtra.id} className='scroll-mt-20'>
        <CardHeader className='flex flex-row items-center justify-between gap-4'>
          <CardTitle className='text-lg'>About</CardTitle>
          <div className='flex items-center gap-1'>
            {profileExtra.diagnostic}
            {editable && profile.summary && (
              <Button
                variant='ghost'
                size='icon'
                aria-label='Edit about'
                onClick={() => setEditingAbout(true)}
              >
                <Icons.edit />
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {profile.summary ? (
            <ExpandableText text={profile.summary} clamp='long' />
          ) : (
            <div className='flex flex-wrap items-center justify-between gap-3'>
              <p className='text-muted-foreground text-sm'>
                Sum up your experience and what you do best.
              </p>
              {editable && (
                <Button variant='outline' size='sm' onClick={() => setEditingAbout(true)}>
                  <Icons.add />
                  Add summary
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {editingAbout && <AboutSheet profile={profile} onOpenChange={setEditingAbout} />}
    </>
  );

  const skills = (
    <>
      {skillGroups ? (
        <SkillsCard isEmpty={flattenedSkills.length === 0} extra={extraFor('skills')}>
          <SkillEntries groups={skillGroups} rowBadge={rowBadgeFor('skills')} />
        </SkillsCard>
      ) : (
        <SkillsSection onEdit={editable ? editSkills : undefined} extra={extraFor('skills')} />
      )}
      {editable && (
        <SkillsSheet
          open={editing === 'skills'}
          onOpenChange={(open) => void setEditing(open ? 'skills' : null)}
        />
      )}
    </>
  );

  const experienceSection = (
    <>
      <ProfileSection
        title='Experience'
        icon={Icons.experience}
        isEmpty={experiences.length === 0}
        emptyText='Add the roles you want on your CV.'
        onAdd={editable ? () => setAddingExperience(true) : undefined}
        id={EXPERIENCE_ID}
        {...extraFor('experience')}
      >
        <ExperienceEntries
          experiences={experiences}
          rowBadge={rowBadgeFor('experience')}
          editable={editable}
        />
      </ProfileSection>
      {addingExperience && <ExperienceFormSheet onOpenChange={setAddingExperience} />}
    </>
  );

  const projectsSection = (
    <>
      <ProfileSection
        title='Projects'
        icon={Icons.workspace}
        isEmpty={projects.length === 0}
        emptyText='Show projects you built or contributed to.'
        onAdd={editable ? () => setAddingProject(true) : undefined}
        {...extraFor('projects')}
      >
        <ProjectEntries
          projects={projects}
          rowBadge={rowBadgeFor('projects')}
          editable={editable}
        />
      </ProfileSection>
      {addingProject && <ProjectFormSheet onOpenChange={setAddingProject} />}
    </>
  );

  const educationSection = (
    <>
      <ProfileSection
        title='Education'
        icon={Icons.education}
        isEmpty={educations.length === 0}
        emptyText='Add your degrees and studies.'
        onAdd={editable ? () => setAddingEducation(true) : undefined}
        {...extraFor('education')}
      >
        <EducationEntries
          educations={educations}
          rowBadge={rowBadgeFor('education')}
          editable={editable}
        />
      </ProfileSection>
      {addingEducation && <EducationFormSheet onOpenChange={setAddingEducation} />}
    </>
  );

  const certificationsSection = (
    <>
      <ProfileSection
        title='Certifications'
        icon={Icons.certification}
        isEmpty={certifications.length === 0}
        emptyText='Add certifications that back up your skills.'
        onAdd={editable ? () => setAddingCertification(true) : undefined}
        {...extraFor('certifications')}
      >
        <CertificationEntries
          certifications={certifications}
          rowBadge={rowBadgeFor('certifications')}
          editable={editable}
        />
      </ProfileSection>
      {addingCertification && <CertificationFormSheet onOpenChange={setAddingCertification} />}
    </>
  );

  const languagesSection = (
    <>
      <ProfileSection
        title='Languages'
        icon={Icons.languages}
        isEmpty={languages.length === 0}
        emptyText='Add the languages you speak.'
        onAdd={editable ? () => setAddingLanguage(true) : undefined}
        {...extraFor('languages')}
      >
        <LanguageEntries
          languages={languages}
          rowBadge={rowBadgeFor('languages')}
          editable={editable}
        />
      </ProfileSection>
      {addingLanguage && <LanguageFormSheet onOpenChange={setAddingLanguage} />}
    </>
  );

  if (diagnostics) {
    return (
      <div className='mx-auto flex w-full max-w-6xl flex-col gap-4 lg:flex-row lg:items-start'>
        <div className='flex min-w-0 flex-1 flex-col gap-4'>
          {header}
          {about}
          {skills}
          {experienceSection}
          {projectsSection}
          {educationSection}
          {certificationsSection}
          {languagesSection}
        </div>
        <aside className='w-full lg:sticky lg:top-4 lg:w-80 lg:shrink-0'>
          <DiagnosticPanel diagnostics={diagnostics} />
        </aside>
      </div>
    );
  }

  const openTarget: Record<CompletenessTarget, () => void> = {
    identity: () => setEditingIdentity('identity'),
    contact: () => setEditingIdentity('contact'),
    links: () => setEditingIdentity('links'),
    about: () => setEditingAbout(true),
    experience: () => setAddingExperience(true),
    'experience-list': () =>
      document.getElementById(EXPERIENCE_ID)?.scrollIntoView({ block: 'start' }),
    education: () => setAddingEducation(true),
    skills: editSkills,
    languages: () => setAddingLanguage(true)
  };

  return (
    <div className='mx-auto flex w-full max-w-6xl flex-col gap-4'>
      {header}
      <CompletenessCard profile={profile} onOpen={(target) => openTarget[target]()} />
      <div className='grid items-start gap-4 lg:grid-cols-3'>
        <div className='flex min-w-0 flex-col gap-4 lg:col-span-2'>
          {about}
          {experienceSection}
          {projectsSection}
        </div>
        <div className='flex min-w-0 flex-col gap-4'>
          {skills}
          {educationSection}
          {certificationsSection}
          {languagesSection}
        </div>
      </div>
    </div>
  );
}

function CvDiagnosticView() {
  const [{ profile, skillGroups, diagnostics }] = useState(() => {
    const now = new Date();
    const mock = buildDiagnosticMock(now);
    return {
      ...mock,
      diagnostics: diagnoseCv(mock.profile, mock.skillGroups, now)
    };
  });
  return <CvProfileContent profile={profile} skillGroups={skillGroups} diagnostics={diagnostics} />;
}

type CvStage = 'start' | 'guide' | 'full';

function CvEditor({ profile }: { profile: ProfileRead }) {
  const [editing] = useQueryState('edit', editParser);
  const [stage, setStage] = useState<CvStage>(() =>
    isEmptyCv(profile) && !editing ? 'start' : 'full'
  );

  if (!editing && stage === 'guide') {
    return (
      <CvGuide
        profile={profile}
        onLeave={() => setStage('start')}
        onFinish={() => setStage('full')}
      />
    );
  }
  if (!editing && stage === 'start' && isEmptyCv(profile)) {
    return <CvStart profile={profile} onManual={() => setStage('guide')} />;
  }
  return <CvProfileContent profile={profile} editable />;
}

function CvLiveView() {
  const { data: profile, isPending, error, refetch } = useReadMyProfile();

  if (isPending) return <CvProfileSkeleton />;
  if (error || !profile) {
    return <SectionLoadError error={error} onRetry={() => void refetch()} />;
  }

  return <CvEditor key={profile.id} profile={profile} />;
}

export function CvProfileView({ diagnostic = false }: { diagnostic?: boolean }) {
  return diagnostic ? <CvDiagnosticView /> : <CvLiveView />;
}
