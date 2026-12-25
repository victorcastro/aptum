'use client';

import { useState } from 'react';

import { Icons } from '@/components/icons';
import { RichText } from '@/components/rich-text';
import { RowActions } from '@/components/section/row-actions';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { deleteExperience } from '@/lib/api/generated/endpoints/profile/profile';
import type { ExperienceRead } from '@/lib/api/generated/models';
import { EMPLOYMENT_TYPE_LABELS, EXPERIENCE_AREA_LABELS, WORK_MODE_LABELS } from '@/lib/labels';
import { formatMonthRange } from '@/lib/month';
import { Badge } from '@/components/ui/badge';
import { CountryName } from '@/features/countries/components/country-name';
import { companyLine } from '../lib/company-line';
import { ExperienceFormSheet } from './experience-form-sheet';

export function ExperienceRowActions({ experience }: { experience: ExperienceRead }) {
  const [detailsOpen, setDetailsOpen] = useState(false);

  const functions = experience.functions ?? [];
  const skills = experience.skills ?? [];
  const { location_city: city, location_country_code: code } = experience;

  return (
    <>
      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className='max-h-[90svh] max-w-[calc(100%-1rem)] gap-5 overflow-y-auto p-5 sm:max-w-xl sm:p-6 md:max-w-2xl lg:max-w-3xl'>
          <DialogHeader>
            <DialogTitle className='pr-8 text-lg leading-snug sm:text-xl'>
              {experience.position}
            </DialogTitle>
            <DialogDescription className='text-sm sm:text-base'>
              {formatMonthRange(experience.start_date, experience.end_date)}
            </DialogDescription>
          </DialogHeader>
          <dl className='grid gap-4 text-sm sm:gap-5 sm:text-base md:grid-cols-2'>
            <div>
              <dt className='text-muted-foreground'>Employer (hired by)</dt>
              <dd>{experience.employer.name}</dd>
            </div>
            <div>
              <dt className='text-muted-foreground'>Client (worked at)</dt>
              <dd>{experience.client?.name ?? 'Direct, no client'}</dd>
            </div>
            {experience.employment_type && (
              <div>
                <dt className='text-muted-foreground'>Employment type</dt>
                <dd>{EMPLOYMENT_TYPE_LABELS[experience.employment_type]}</dd>
              </div>
            )}
            {experience.work_mode && (
              <div>
                <dt className='text-muted-foreground'>Work mode</dt>
                <dd>{WORK_MODE_LABELS[experience.work_mode]}</dd>
              </div>
            )}
            {(city || code) && (
              <div>
                <dt className='text-muted-foreground'>Location</dt>
                <dd>
                  {city}
                  {city && code && ', '}
                  <CountryName code={code} />
                </dd>
              </div>
            )}
            {experience.area && (
              <div>
                <dt className='text-muted-foreground'>Area</dt>
                <dd>{EXPERIENCE_AREA_LABELS[experience.area]}</dd>
              </div>
            )}
            {experience.description && (
              <div className='md:col-span-2'>
                <dt className='text-muted-foreground'>Description</dt>
                <dd>
                  <RichText text={experience.description} />
                </dd>
              </div>
            )}
            {functions.length > 0 && (
              <div className='md:col-span-2'>
                <dt className='text-muted-foreground'>Responsibilities</dt>
                <dd>
                  <ul className='mt-1 ml-5 list-disc space-y-1.5'>
                    {functions.map((item) => (
                      <li key={item.id}>
                        <RichText text={item.description} />
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            )}
            {skills.length > 0 && (
              <div className='md:col-span-2'>
                <dt className='text-muted-foreground'>Technologies</dt>
                <dd>
                  <ul className='mt-1 flex flex-wrap gap-2'>
                    {skills.map((skill) => (
                      <li key={skill.id}>
                        <Badge variant='secondary'>{skill.name}</Badge>
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            )}
          </dl>
        </DialogContent>
      </Dialog>
      <RowActions
        noun='experience'
        label={`${experience.position} at ${companyLine(experience.employer, experience.client)}`}
        onDelete={() => deleteExperience(experience.id)}
        renderEdit={(onOpenChange) => (
          <ExperienceFormSheet experience={experience} onOpenChange={onOpenChange} />
        )}
      >
        <DropdownMenuItem onClick={() => setDetailsOpen(true)}>
          <Icons.eye className='mr-2 h-4 w-4' /> View details
        </DropdownMenuItem>
      </RowActions>
    </>
  );
}
