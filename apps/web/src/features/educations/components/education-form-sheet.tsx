'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { ActiveField, CountryField, NumberField, TextField } from '@/components/forms/form-fields';
import { Icons } from '@/components/icons';
import { FormSheet } from '@/components/section/form-sheet';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { useSectionSave } from '@/features/profile/hooks/use-profile';
import { getListDegreesQueryKey } from '@/lib/api/generated/endpoints/commons/commons';
import { addEducation, updateEducation } from '@/lib/api/generated/endpoints/profile/profile';
import { ApiError } from '@/lib/api/fetcher';
import type { EducationRead } from '@/lib/api/generated/models';
import { changedFields } from '@/lib/schemas';
import {
  MAX_YEAR,
  MIN_YEAR,
  educationFormSchema,
  type EducationFormInput,
  type EducationFormValues
} from '../schemas/education';
import { DegreeField } from './degree-field';

const blankValues: Partial<EducationFormInput> = {
  institution: '',
  field_of_study: null,
  location_city: null,
  location_country_code: null,
  is_active: true,
  start_year: null,
  end_year: null
};

interface EducationFormSheetProps {
  education?: EducationRead;
  onOpenChange: (open: boolean) => void;
}

export function EducationFormSheet({ education, onOpenChange }: EducationFormSheetProps) {
  const save = useSectionSave('Education', () => onOpenChange(false));
  const queryClient = useQueryClient();
  const defaultValues: Partial<EducationFormInput> = education
    ? {
        institution: education.institution,
        degree_id: education.degree_id,
        field_of_study: education.field_of_study ?? null,
        location_city: education.location_city ?? null,
        location_country_code: education.location_country_code ?? null,
        is_active: education.is_active ?? true,
        start_year: education.start_year ?? null,
        end_year: education.end_year ?? null
      }
    : blankValues;

  const form = useForm<EducationFormInput, unknown, EducationFormValues>({
    resolver: zodResolver(educationFormSchema),
    defaultValues
  });

  const refreshOnUnknownDegree = async (request: () => Promise<unknown>) => {
    try {
      await request();
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status === 404 &&
        error.message === 'Degree not found'
      ) {
        form.setError('degree_id', {
          message: 'That degree is no longer available. Pick it again.'
        });
        await queryClient.invalidateQueries({ queryKey: getListDegreesQueryKey() });
      }
      throw error;
    }
  };

  const onSubmit = form.handleSubmit((values) => {
    if (!education) return save('added', () => refreshOnUnknownDegree(() => addEducation(values)));
    const changes = changedFields(values, defaultValues);
    return save('updated', () =>
      refreshOnUnknownDegree(async () => {
        if (Object.keys(changes).length > 0) await updateEducation(education.id, changes);
      })
    );
  });

  return (
    <FormSheet
      open
      onOpenChange={onOpenChange}
      title={education ? 'Edit education' : 'Add education'}
      description='A degree or course of study.'
      submitLabel={education ? 'Save changes' : 'Add education'}
      isSubmitting={form.formState.isSubmitting}
      dirty={form.formState.isDirty}
      onSubmit={onSubmit}
      footerStart={<ActiveField control={form.control} name='is_active' />}
    >
      <FieldGroup>
        <TextField control={form.control} name='institution' label='Institution' required />
        <DegreeField
          control={form.control}
          name='degree_id'
          label='Degree'
          description='Not in the list? It will be added in a future update.'
          required
        />
        <TextField
          control={form.control}
          name='field_of_study'
          label='Field of study'
          placeholder='Computer Science'
          emptyAsNull
        />
        <div className='grid gap-4 sm:grid-cols-2'>
          <TextField control={form.control} name='location_city' label='City' emptyAsNull />
          <CountryField control={form.control} name='location_country_code' label='Country' />
        </div>
        <div className='grid gap-4 sm:grid-cols-2'>
          <NumberField
            control={form.control}
            name='start_year'
            label='Start year'
            min={MIN_YEAR}
            max={MAX_YEAR}
            placeholder='2016'
          />
          <NumberField
            control={form.control}
            name='end_year'
            label='End year'
            min={MIN_YEAR}
            max={MAX_YEAR}
            placeholder='2020'
          />
        </div>
      </FieldGroup>
    </FormSheet>
  );
}

export function AddEducationButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Icons.add />
        Add education
      </Button>
      {open && <EducationFormSheet onOpenChange={setOpen} />}
    </>
  );
}
