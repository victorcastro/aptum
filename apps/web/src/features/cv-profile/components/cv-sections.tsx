'use client';

import { useState } from 'react';

import { Icons } from '@/components/icons';
import { RichText } from '@/components/rich-text';
import { RowActions } from '@/components/section/row-actions';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { CertificationFormSheet } from '@/features/certifications/components/certification-form-sheet';
import { useCountryName } from '@/features/countries/hooks/use-countries';
import { EducationFormSheet } from '@/features/educations/components/education-form-sheet';
import { ExperienceFormSheet } from '@/features/experiences/components/experience-form-sheet';
import { companyLine } from '@/features/experiences/lib/company-line';
import { LanguageFormSheet } from '@/features/languages/components/language-form-sheet';
import { useLanguageLevelLabel } from '@/features/languages/hooks/use-language-catalog';
import { useToggleActive } from '@/features/profile/hooks/use-profile';
import { locationLabel } from '@/features/profile/lib/profile';
import { ProjectFormSheet } from '@/features/projects/components/project-form-sheet';
import { categoryLabel } from '@/features/skills/hooks/use-skill-categories';
import {
  deleteCertification,
  deleteEducation,
  deleteExperience,
  deleteLanguage,
  deleteProject,
  updateExperience
} from '@/lib/api/generated/endpoints/profile/profile';
import type {
  CertificationRead,
  EducationRead,
  ExperienceRead,
  LanguageRead,
  ProfileSkillGroup,
  ProjectRead
} from '@/lib/api/generated/models';
import { EMPLOYMENT_TYPE_LABELS, WORK_MODE_LABELS } from '@/lib/labels';
import { formatMonth, formatMonthRange, formatYearRange } from '@/lib/month';
import { cn } from '@/lib/utils';
import { durationLabel, initials } from '../lib/cv-profile';
import { EntryList, ExpandableText } from './profile-section';

function Meta({ parts }: { parts: Array<string | null | undefined | false> }) {
  const text = parts.filter(Boolean).join(' · ');
  return text ? <p className='text-muted-foreground text-sm'>{text}</p> : null;
}

function ExternalAnchor({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target='_blank'
      rel='noopener noreferrer'
      className='text-primary inline-flex items-center gap-1 text-sm font-medium hover:underline'
    >
      {children}
      <Icons.externalLink className='size-3.5' />
    </a>
  );
}

function CompanyLogo({ experience }: { experience: ExperienceRead }) {
  const company = experience.client ?? experience.employer;
  return (
    <Avatar className='size-12 rounded-md after:rounded-md'>
      {company.logo_url && (
        <AvatarImage src={company.logo_url} alt='' className='rounded-md bg-white object-contain' />
      )}
      <AvatarFallback className='rounded-md'>
        {initials(company.name) || <Icons.company className='size-5' />}
      </AvatarFallback>
    </Avatar>
  );
}

function ExperienceVisibilityItem({ experience }: { experience: ExperienceRead }) {
  const toggle = useToggleActive('experiences', updateExperience);
  const hidden = experience.is_active === false;
  return (
    <DropdownMenuItem onClick={() => toggle.mutate({ id: experience.id, is_active: hidden })}>
      {hidden ? <Icons.eye className='mr-2 h-4 w-4' /> : <Icons.eyeOff className='mr-2 h-4 w-4' />}
      {hidden ? 'Show on CV' : 'Hide from CV'}
    </DropdownMenuItem>
  );
}

function ExperienceActions({ experience }: { experience: ExperienceRead }) {
  return (
    <RowActions
      noun='experience'
      label={`${experience.position} at ${companyLine(experience.employer, experience.client)}`}
      onDelete={() => deleteExperience(experience.id)}
      renderEdit={(onOpenChange) => (
        <ExperienceFormSheet experience={experience} onOpenChange={onOpenChange} />
      )}
    >
      <ExperienceVisibilityItem experience={experience} />
    </RowActions>
  );
}

function ExperienceEntry({
  experience,
  now,
  rowBadge,
  editable
}: {
  experience: ExperienceRead;
  now: Date;
  rowBadge?: (id: number) => React.ReactNode;
  editable: boolean;
}) {
  const countryName = useCountryName();
  const [expanded, setExpanded] = useState(false);
  const hidden = experience.is_active === false;
  const end = experience.is_current ? null : experience.end_date;
  const duration = durationLabel(experience.start_date, end, now);
  const functions = experience.functions ?? [];
  const skills = experience.skills ?? [];
  const expandToggle = hidden && (
    <Button
      variant='ghost'
      size='icon-xs'
      aria-expanded={expanded}
      aria-label={`${expanded ? 'Collapse' : 'Expand'} ${experience.position}`}
      onClick={() => setExpanded((open) => !open)}
    >
      <Icons.chevronDown className={cn('transition-transform', expanded && 'rotate-180')} />
    </Button>
  );

  if (hidden && !expanded) {
    return (
      <li className='text-muted-foreground flex items-center justify-between gap-4 py-2!'>
        <div className='flex min-w-0 items-center gap-2 text-sm'>
          <Badge variant='outline'>Hidden</Badge>
          <span className='truncate'>
            <span className='text-foreground font-medium'>{experience.position}</span>
            {' · '}
            {companyLine(experience.employer, experience.client)}
          </span>
        </div>
        <div className='flex shrink-0 items-center gap-1'>
          <span className='text-sm whitespace-nowrap'>
            {formatMonthRange(experience.start_date, end)}
            {duration && ` · ${duration}`}
          </span>
          {expandToggle}
          {editable && <ExperienceActions experience={experience} />}
        </div>
      </li>
    );
  }

  return (
    <li className={cn('flex gap-4', hidden && 'opacity-60')}>
      <CompanyLogo experience={experience} />
      <div className='flex min-w-0 flex-1 flex-col gap-1'>
        <div className='flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5'>
          <div className='flex min-w-0 flex-wrap items-baseline gap-x-2'>
            <h3 className='text-base font-semibold'>{experience.position}</h3>
            {hidden && <Badge variant='outline'>Hidden</Badge>}
            {rowBadge?.(experience.id)}
            {duration && <span className='text-muted-foreground text-sm'>· {duration}</span>}
          </div>
          <div className='flex items-center gap-1'>
            <p className='text-muted-foreground text-sm whitespace-nowrap'>
              {formatMonthRange(experience.start_date, end)}
            </p>
            {expandToggle}
            {editable && <ExperienceActions experience={experience} />}
          </div>
        </div>
        <p className='text-sm'>
          {[
            companyLine(experience.employer, experience.client),
            experience.employment_type && EMPLOYMENT_TYPE_LABELS[experience.employment_type]
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <Meta
          parts={[
            locationLabel([
              experience.location_city,
              countryName(experience.location_country_code)
            ]),
            experience.work_mode && WORK_MODE_LABELS[experience.work_mode]
          ]}
        />
        {experience.description && (
          <ExpandableText text={experience.description} className='mt-2' />
        )}
        {functions.length > 0 && (
          <ul className='mt-2 list-disc space-y-1 pl-5 text-sm'>
            {functions.map((item) => (
              <li key={item.id}>
                <RichText text={item.description} />
              </li>
            ))}
          </ul>
        )}
        {skills.length > 0 && (
          <p className='text-muted-foreground mt-2 text-sm'>
            <span className='font-medium'>Technologies:</span>{' '}
            {skills.map((skill) => skill.name).join(', ')}
          </p>
        )}
      </div>
    </li>
  );
}

export function ExperienceEntries({
  experiences,
  rowBadge,
  editable = false
}: {
  experiences: ExperienceRead[];
  rowBadge?: (id: number) => React.ReactNode;
  editable?: boolean;
}) {
  const [now] = useState(() => new Date());
  return (
    <EntryList>
      {experiences.map((experience) => (
        <ExperienceEntry
          key={experience.id}
          experience={experience}
          now={now}
          rowBadge={rowBadge}
          editable={editable}
        />
      ))}
    </EntryList>
  );
}

function educationDates(education: EducationRead): string | null {
  if (education.start_year != null || education.end_year != null) {
    return formatYearRange(education.start_year, education.end_year);
  }
  return null;
}

export function EducationEntries({
  educations,
  rowBadge,
  editable = false
}: {
  educations: EducationRead[];
  rowBadge?: (id: number) => React.ReactNode;
  editable?: boolean;
}) {
  const countryName = useCountryName();
  return (
    <EntryList>
      {educations.map((education) => (
        <li key={education.id} className='flex min-w-0 flex-col gap-1'>
          <div className='flex items-center gap-2'>
            <h3 className='text-base font-semibold'>{education.institution}</h3>
            {rowBadge?.(education.id)}
            {editable && (
              <div className='ml-auto'>
                <RowActions
                  noun='education'
                  label={`${education.degree.name} at ${education.institution}`}
                  onDelete={() => deleteEducation(education.id)}
                  renderEdit={(onOpenChange) => (
                    <EducationFormSheet education={education} onOpenChange={onOpenChange} />
                  )}
                />
              </div>
            )}
          </div>
          <p className='text-sm'>
            {[education.degree.name, education.field_of_study].filter(Boolean).join(', ')}
          </p>
          <Meta
            parts={[
              educationDates(education),
              locationLabel([education.location_city, countryName(education.location_country_code)])
            ]}
          />
        </li>
      ))}
    </EntryList>
  );
}

export function SkillEntries({
  groups,
  rowBadge
}: {
  groups: ProfileSkillGroup[];
  rowBadge?: (id: number) => React.ReactNode;
}) {
  return (
    <div className='flex flex-col gap-5'>
      {groups.map((group) => (
        <div key={group.category?.id ?? 'other'} className='flex flex-col gap-2'>
          <h3 className='text-muted-foreground text-xs font-semibold tracking-wide uppercase'>
            {categoryLabel(group.category)}
          </h3>
          <ul className='flex flex-wrap items-baseline gap-x-1 text-sm'>
            {group.skills.map((skill, index) => (
              <li key={skill.id} className='flex items-center'>
                <span className='font-medium'>{skill.name}</span>
                {rowBadge && (
                  <span className='ml-1 inline-flex empty:hidden'>{rowBadge(skill.id)}</span>
                )}
                {index < group.skills.length - 1 && <span aria-hidden>,</span>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function LanguageEntries({
  languages,
  rowBadge,
  editable = false
}: {
  languages: LanguageRead[];
  rowBadge?: (id: number) => React.ReactNode;
  editable?: boolean;
}) {
  const levelLabel = useLanguageLevelLabel();
  return (
    <ul className='flex flex-col gap-2'>
      {languages.map((language) => (
        <li key={language.id} className='flex items-center gap-2'>
          <div className='flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2'>
            <span className='font-medium'>
              {language.language_name || (
                <span className='text-muted-foreground'>Unnamed language</span>
              )}
            </span>
            <span className='text-muted-foreground text-sm'>
              {levelLabel(language.proficiency)}
            </span>
            {rowBadge?.(language.id)}
          </div>
          {editable && (
            <RowActions
              noun='language'
              label={language.language_name || 'Unnamed language'}
              onDelete={() => deleteLanguage(language.id)}
              renderEdit={(onOpenChange) => (
                <LanguageFormSheet language={language} onOpenChange={onOpenChange} />
              )}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

export function CertificationEntries({
  certifications,
  rowBadge,
  editable = false
}: {
  certifications: CertificationRead[];
  rowBadge?: (id: number) => React.ReactNode;
  editable?: boolean;
}) {
  return (
    <EntryList>
      {certifications.map((certification) => (
        <li key={certification.id} className='flex min-w-0 flex-col gap-1'>
          <div className='flex items-center gap-2'>
            <h3 className='text-base font-semibold'>{certification.name}</h3>
            {rowBadge?.(certification.id)}
            {editable && (
              <div className='ml-auto'>
                <RowActions
                  noun='certification'
                  label={certification.name}
                  onDelete={() => deleteCertification(certification.id)}
                  renderEdit={(onOpenChange) => (
                    <CertificationFormSheet
                      certification={certification}
                      onOpenChange={onOpenChange}
                    />
                  )}
                />
              </div>
            )}
          </div>
          <p className='text-sm'>{certification.issuing_organization}</p>
          <Meta
            parts={[
              certification.issue_date && `Issued ${formatMonth(certification.issue_date)}`,
              certification.expiration_date &&
                `Expires ${formatMonth(certification.expiration_date)}`
            ]}
          />
          <Meta
            parts={[certification.credential_id && `Credential ID ${certification.credential_id}`]}
          />
          {certification.credential_url && certification.show_credential_url && (
            <ExternalAnchor href={certification.credential_url}>Show credential</ExternalAnchor>
          )}
        </li>
      ))}
    </EntryList>
  );
}

export function ProjectEntries({
  projects,
  rowBadge,
  editable = false
}: {
  projects: ProjectRead[];
  rowBadge?: (id: number) => React.ReactNode;
  editable?: boolean;
}) {
  return (
    <EntryList>
      {projects.map((project) => (
        <li key={project.id} className='flex flex-col gap-1'>
          <div className='flex items-center gap-2'>
            <h3 className='text-base font-semibold'>{project.name}</h3>
            {rowBadge?.(project.id)}
            {editable && (
              <div className='ml-auto'>
                <RowActions
                  noun='project'
                  label={project.name}
                  onDelete={() => deleteProject(project.id)}
                  renderEdit={(onOpenChange) => (
                    <ProjectFormSheet project={project} onOpenChange={onOpenChange} />
                  )}
                />
              </div>
            )}
          </div>
          <Meta
            parts={[
              (project.start_date || project.end_date) &&
                formatMonthRange(project.start_date, project.end_date)
            ]}
          />
          {project.description && <ExpandableText text={project.description} className='mt-1' />}
          {project.url && <ExternalAnchor href={project.url}>Show project</ExternalAnchor>}
        </li>
      ))}
    </EntryList>
  );
}
