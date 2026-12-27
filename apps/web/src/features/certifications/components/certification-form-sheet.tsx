'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { ActiveField, MonthField, SwitchField, TextField } from '@/components/forms/form-fields';
import { Icons } from '@/components/icons';
import type { FormFocus } from '@/components/section/form-focus';
import { FormSheet } from '@/components/section/form-sheet';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { useSectionSave } from '@/features/cvs/hooks/use-current-cv';
import { addCertification, updateCertification } from '@/lib/api/generated/endpoints/cvs/cvs';
import type { CertificationRead } from '@/lib/api/generated/models';
import { changedFields } from '@/lib/schemas';
import {
  certificationFormSchema,
  type CertificationFormInput,
  type CertificationFormValues
} from '../schemas/certification';

const blankValues: CertificationFormInput = {
  name: '',
  issuing_organization: '',
  issue_date: null,
  expiration_date: null,
  credential_id: null,
  credential_url: null,
  show_credential_url: true,
  is_active: true
};

interface CertificationFormSheetProps {
  certification?: CertificationRead;
  focus?: FormFocus;
  onOpenChange: (open: boolean) => void;
}

export function CertificationFormSheet({
  certification,
  focus,
  onOpenChange
}: CertificationFormSheetProps) {
  const save = useSectionSave('Certification', () => onOpenChange(false));
  const defaultValues: CertificationFormInput = certification
    ? {
        name: certification.name,
        issuing_organization: certification.issuing_organization,
        issue_date: certification.issue_date,
        expiration_date: certification.expiration_date,
        credential_id: certification.credential_id,
        credential_url: certification.credential_url,
        show_credential_url: certification.show_credential_url,
        is_active: certification.is_active
      }
    : blankValues;

  const form = useForm<CertificationFormInput, unknown, CertificationFormValues>({
    resolver: zodResolver(certificationFormSchema),
    defaultValues
  });

  const onSubmit = form.handleSubmit((values) => {
    if (!certification) return save('added', () => addCertification(values));
    const changes = changedFields(values, defaultValues);
    return save('updated', async () => {
      if (Object.keys(changes).length > 0) await updateCertification(certification.id, changes);
    });
  });

  return (
    <FormSheet
      open
      focus={focus}
      onOpenChange={onOpenChange}
      title={certification ? 'Edit certification' : 'Add certification'}
      description='A certificate or credential. Dates are month and year only.'
      submitLabel={certification ? 'Save changes' : 'Add certification'}
      isSubmitting={form.formState.isSubmitting}
      dirty={form.formState.isDirty}
      onSubmit={onSubmit}
      footerStart={<ActiveField control={form.control} name='is_active' />}
    >
      <FieldGroup>
        <TextField
          control={form.control}
          name='name'
          label='Name'
          placeholder='AWS Certified Solutions Architect'
          maxLength={255}
          required
        />
        <TextField
          control={form.control}
          name='issuing_organization'
          label='Issued by'
          placeholder='Amazon Web Services'
          maxLength={255}
          required
        />
        <div className='grid gap-4 sm:grid-cols-2'>
          <MonthField control={form.control} name='issue_date' label='Issued' />
          <MonthField
            control={form.control}
            name='expiration_date'
            label='Expires'
            placeholder='No expiry'
          />
        </div>
        <TextField
          control={form.control}
          name='credential_id'
          label='Credential ID'
          maxLength={255}
          emptyAsNull
        />
        <TextField
          control={form.control}
          name='credential_url'
          label='Credential URL'
          type='url'
          placeholder='https://'
          maxLength={500}
          emptyAsNull
        />
        <SwitchField
          control={form.control}
          name='show_credential_url'
          label='Show the credential link on the CV'
          description='The link stays saved either way.'
        />
      </FieldGroup>
    </FormSheet>
  );
}

export function AddCertificationButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Icons.add />
        Add certification
      </Button>
      {open && <CertificationFormSheet onOpenChange={setOpen} />}
    </>
  );
}
