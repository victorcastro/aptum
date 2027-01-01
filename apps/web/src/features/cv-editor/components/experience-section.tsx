'use client';

import { useState } from 'react';

import { Icons } from '@/components/icons';
import { RichText } from '@/components/rich-text';
import { RowActions } from '@/components/section/row-actions';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { useCountryName } from '@/features/countries/hooks/use-countries';
import { ReviewedEntry, ReviewMark } from '@/features/cv-review/components/reviewed-part';
import { useToggleActive } from '@/features/cvs/hooks/use-current-cv';
import { ExperienceFormSheet } from '@/features/experiences/components/experience-form-sheet';
import { companyLine } from '@/features/experiences/lib/company-line';
import { deleteExperience, updateExperience } from '@/lib/api/generated/endpoints/cvs/cvs';
import type { ExperienceRead } from '@/lib/api/generated/models';
import { locationLabel } from '@/lib/format';
import { EMPLOYMENT_TYPE_LABELS, WORK_MODE_LABELS } from '@/lib/labels';
import { formatMonthRange } from '@/lib/month';
import { cn } from '@/lib/utils';
import { durationLabel, initials } from '../lib/cv-entries';
import { Meta } from './entry-parts';
import { EntryList, ExpandableText, SectionCard } from './section-card';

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
      editInView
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

function ExperienceEntry({ experience, now }: { experience: ExperienceRead; now: Date }) {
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
            {duration && `${duration} · `}
            {formatMonthRange(experience.start_date, end)}
          </span>
          {expandToggle}
          <ExperienceActions experience={experience} />
        </div>
      </li>
    );
  }

  return (
    <ReviewedEntry
      section='experience'
      entryId={experience.id}
      className={cn('flex gap-4', hidden && 'opacity-60')}
    >
      <CompanyLogo experience={experience} />
      <div className='flex min-w-0 flex-1 flex-col gap-1'>
        <div className='flex items-start justify-between gap-x-4'>
          <div className='flex min-w-0 flex-wrap items-baseline gap-x-2'>
            <h3 className='text-base font-semibold'>{experience.position}</h3>
            {hidden && <Badge variant='outline'>Hidden</Badge>}
            <span className='text-muted-foreground text-sm'>
              · {duration && `${duration} · `}
              <span className='whitespace-nowrap'>
                {formatMonthRange(experience.start_date, end)}
              </span>
            </span>
            <ReviewMark section='experience' entryId={experience.id} name={experience.position} />
          </div>
          <div className='-mt-1 flex shrink-0 items-center gap-1'>
            {expandToggle}
            <ExperienceActions experience={experience} />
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
    </ReviewedEntry>
  );
}

function ExperienceEntries({ experiences }: { experiences: ExperienceRead[] }) {
  const [now] = useState(() => new Date());
  return (
    <EntryList>
      {experiences.map((experience) => (
        <ExperienceEntry key={experience.id} experience={experience} now={now} />
      ))}
    </EntryList>
  );
}

export function ExperienceSection({
  experiences,
  onAdd
}: {
  experiences: ExperienceRead[];
  onAdd: () => void;
}) {
  return (
    <SectionCard
      section='experience'
      title='Experience'
      icon={Icons.experience}
      isEmpty={experiences.length === 0}
      emptyText='Add the roles you want on your CV.'
      onAdd={onAdd}
    >
      <ExperienceEntries experiences={experiences} />
    </SectionCard>
  );
}
