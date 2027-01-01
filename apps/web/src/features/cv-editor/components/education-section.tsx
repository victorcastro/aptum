'use client';

import { Icons } from '@/components/icons';
import { RowActions } from '@/components/section/row-actions';
import { useCountryName } from '@/features/countries/hooks/use-countries';
import { ReviewedEntry, ReviewMark } from '@/features/cv-review/components/reviewed-part';
import { EducationFormSheet } from '@/features/educations/components/education-form-sheet';
import { deleteEducation } from '@/lib/api/generated/endpoints/cvs/cvs';
import type { EducationRead } from '@/lib/api/generated/models';
import { locationLabel } from '@/lib/format';
import { formatYearRange } from '@/lib/month';
import { Meta } from './entry-parts';
import { EntryList, SectionCard } from './section-card';

function educationDates(education: EducationRead): string | null {
  if (education.start_year != null || education.end_year != null) {
    return formatYearRange(education.start_year, education.end_year);
  }
  return null;
}

function EducationEntries({ educations }: { educations: EducationRead[] }) {
  const countryName = useCountryName();
  return (
    <EntryList>
      {educations.map((education) => (
        <ReviewedEntry
          key={education.id}
          section='education'
          entryId={education.id}
          className='flex min-w-0 flex-col gap-1'
        >
          <div className='flex items-center gap-2'>
            <h3 className='text-base font-semibold'>{education.institution}</h3>
            <ReviewMark section='education' entryId={education.id} name={education.institution} />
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
        </ReviewedEntry>
      ))}
    </EntryList>
  );
}

export function EducationSection({
  educations,
  onAdd
}: {
  educations: EducationRead[];
  onAdd: () => void;
}) {
  return (
    <SectionCard
      section='education'
      title='Education'
      icon={Icons.education}
      isEmpty={educations.length === 0}
      emptyText='Add your degrees and studies.'
      onAdd={onAdd}
    >
      <EducationEntries educations={educations} />
    </SectionCard>
  );
}
