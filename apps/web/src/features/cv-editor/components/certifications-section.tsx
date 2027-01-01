'use client';

import { Icons } from '@/components/icons';
import { RowActions } from '@/components/section/row-actions';
import { CertificationFormSheet } from '@/features/certifications/components/certification-form-sheet';
import { ReviewedEntry, ReviewMark } from '@/features/cv-review/components/reviewed-part';
import { deleteCertification } from '@/lib/api/generated/endpoints/cvs/cvs';
import type { CertificationRead } from '@/lib/api/generated/models';
import { formatMonth } from '@/lib/month';
import { ExternalAnchor, Meta } from './entry-parts';
import { EntryList, SectionCard } from './section-card';

function CertificationEntries({ certifications }: { certifications: CertificationRead[] }) {
  return (
    <EntryList>
      {certifications.map((certification) => (
        <ReviewedEntry
          key={certification.id}
          section='certifications'
          entryId={certification.id}
          className='flex min-w-0 flex-col gap-1'
        >
          <div className='flex items-center gap-2'>
            <h3 className='text-base font-semibold'>{certification.name}</h3>
            <ReviewMark
              section='certifications'
              entryId={certification.id}
              name={certification.name}
            />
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
        </ReviewedEntry>
      ))}
    </EntryList>
  );
}

export function CertificationsSection({
  certifications,
  onAdd
}: {
  certifications: CertificationRead[];
  onAdd: () => void;
}) {
  return (
    <SectionCard
      section='certifications'
      title='Certifications'
      icon={Icons.certification}
      isEmpty={certifications.length === 0}
      emptyText='Add certifications that back up your skills.'
      onAdd={onAdd}
      addLabel='Add certification'
    >
      <CertificationEntries certifications={certifications} />
    </SectionCard>
  );
}
