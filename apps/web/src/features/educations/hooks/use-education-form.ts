'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';

import { useSectionSave } from '@/features/profile/hooks/use-profile';
import { ApiError } from '@/lib/api/fetcher';
import { getListDegreesQueryKey } from '@/lib/api/generated/endpoints/commons/commons';
import { addEducation, updateEducation } from '@/lib/api/generated/endpoints/profile/profile';
import type { EducationRead } from '@/lib/api/generated/models';
import { changedFields } from '@/lib/schemas';
import {
  educationFormSchema,
  type EducationFormInput,
  type EducationFormValues
} from '../schemas/education';

const blankValues: Partial<EducationFormInput> = {
  institution: '',
  field_of_study: null,
  location_city: null,
  location_country_code: null,
  is_active: true,
  start_year: null,
  end_year: null
};

interface EducationFormOptions {
  education?: EducationRead;
  onDone: () => void;
  confirm?: boolean;
}

export function useEducationForm({ education, onDone, confirm = true }: EducationFormOptions) {
  const save = useSectionSave('Education', onDone, confirm);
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

  return { form, onSubmit };
}
