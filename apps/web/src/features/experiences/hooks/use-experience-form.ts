'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import type { CompanyOption } from '@/features/companies/lib/company';
import { useSectionSave } from '@/features/profile/hooks/use-profile';
import { fieldErrors } from '@/lib/api/errors';
import { addExperience, updateExperience } from '@/lib/api/generated/endpoints/profile/profile';
import type { ExperienceRead } from '@/lib/api/generated/models';
import { changedFields } from '@/lib/schemas';
import type { ExperienceSkill } from '../components/experience-skills-field';
import {
  experienceFormSchema,
  type ExperienceFormInput,
  type ExperienceFormValues
} from '../schemas/experience';

const blankValues: Partial<ExperienceFormInput> = {
  position: '',
  client_id: null,
  employment_type: null,
  work_mode: null,
  location_city: null,
  location_country_code: null,
  start_date: '',
  end_date: null,
  is_active: true,
  description: null,
  functions: [],
  skill_ids: [],
  area: null
};

function toFormValues(experience: ExperienceRead): ExperienceFormInput {
  return {
    position: experience.position,
    employer_id: experience.employer.id,
    client_id: experience.client?.id ?? null,
    employment_type: experience.employment_type,
    work_mode: experience.work_mode,
    location_city: experience.location_city,
    location_country_code: experience.location_country_code,
    start_date: experience.start_date,
    end_date: experience.end_date,
    is_active: experience.is_active,
    description: experience.description,
    functions: (experience.functions ?? []).map((item) => item.description),
    skill_ids: (experience.skills ?? []).map((skill) => skill.id),
    area: experience.area ?? null
  };
}

interface ExperienceFormOptions {
  experience?: ExperienceRead;
  onDone: () => void;
  confirm?: boolean;
}

export function useExperienceForm({ experience, onDone, confirm = true }: ExperienceFormOptions) {
  const save = useSectionSave('Experience', onDone, confirm);
  const [employer, setEmployer] = useState<CompanyOption | null>(experience?.employer ?? null);
  const [client, setClient] = useState<CompanyOption | null>(experience?.client ?? null);
  const [hasClient, setHasClient] = useState(Boolean(experience?.client));
  const [isCurrent, setIsCurrent] = useState(experience ? !experience.end_date : false);
  const [skills, setSkills] = useState<ExperienceSkill[]>(experience?.skills ?? []);
  const defaultValues = experience ? toFormValues(experience) : blankValues;

  const form = useForm<ExperienceFormInput, unknown, ExperienceFormValues>({
    resolver: zodResolver(experienceFormSchema),
    defaultValues
  });

  const surfaceFunctionsError = (error: unknown): never => {
    const message = Object.entries(fieldErrors(error)).find(
      ([key]) => key === 'functions' || /^\d+$/.test(key)
    )?.[1];
    if (message) form.setError('functions', { message });
    throw error;
  };

  const onSubmit = form.handleSubmit((values) => {
    if (!isCurrent && !values.end_date) {
      form.setError('end_date', { message: 'Choose the end month' });
      return;
    }
    if (hasClient && !values.client_id) {
      form.setError('client_id', { message: 'Choose the client company' });
      return;
    }
    if (!experience) return save('added', () => addExperience(values).catch(surfaceFunctionsError));
    const changes = changedFields(values, defaultValues);
    return save('updated', async () => {
      if (Object.keys(changes).length > 0) {
        await updateExperience(experience.id, changes).catch(surfaceFunctionsError);
      }
    });
  });

  return {
    form,
    onSubmit,
    employer,
    setEmployer,
    client,
    setClient,
    hasClient,
    setHasClient,
    isCurrent,
    setIsCurrent,
    skills,
    setSkills
  };
}
