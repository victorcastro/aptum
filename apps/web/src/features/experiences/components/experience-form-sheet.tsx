'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import {
  ActiveField,
  CountryField,
  MonthField,
  RichTextField,
  SelectField,
  TextField
} from '@/components/forms/form-fields';
import { Icons } from '@/components/icons';
import { FormSection } from '@/components/section/form-sections';
import { FormSheet } from '@/components/section/form-sheet';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { CompanyCombobox } from '@/features/companies/components/company-combobox';
import type { CompanyOption } from '@/features/companies/lib/company';
import { useSectionSave } from '@/features/profile/hooks/use-profile';
import { addExperience, updateExperience } from '@/lib/api/generated/endpoints/profile/profile';
import type { ExperienceRead } from '@/lib/api/generated/models';
import { fieldErrors } from '@/lib/api/errors';
import { changedFields } from '@/lib/schemas';
import {
  EMPLOYMENT_TYPE_LABELS,
  EXPERIENCE_AREA_LABELS,
  WORK_MODE_LABELS,
  toOptions
} from '@/lib/labels';
import { companyLine } from '../lib/company-line';
import { ExperienceSkillsField, type ExperienceSkill } from './experience-skills-field';
import { ResponsibilitiesEditor } from './responsibilities-editor';
import {
  experienceFormSchema,
  type ExperienceFormInput,
  type ExperienceFormValues
} from '../schemas/experience';

const employmentTypeOptions = toOptions(EMPLOYMENT_TYPE_LABELS);
const workModeOptions = toOptions(WORK_MODE_LABELS);
const areaOptions = toOptions(EXPERIENCE_AREA_LABELS);

const SECTIONS: ReadonlyArray<{
  id: string;
  title: string;
  fields: ReadonlyArray<keyof ExperienceFormInput>;
}> = [
  {
    id: 'experience',
    title: 'Experience',
    fields: [
      'position',
      'employer_id',
      'client_id',
      'employment_type',
      'work_mode',
      'area',
      'start_date',
      'end_date',
      'location_city',
      'location_country_code'
    ]
  },
  {
    id: 'description',
    title: 'Description',
    fields: ['description', 'functions', 'skill_ids']
  }
];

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

interface ExperienceFormSheetProps {
  experience?: ExperienceRead;
  onOpenChange: (open: boolean) => void;
}

export function ExperienceFormSheet({ experience, onOpenChange }: ExperienceFormSheetProps) {
  const employerId = useId();
  const clientId = useId();
  const save = useSectionSave('Experience', () => onOpenChange(false));
  const [employer, setEmployer] = useState<CompanyOption | null>(experience?.employer ?? null);
  const [client, setClient] = useState<CompanyOption | null>(experience?.client ?? null);
  const [hasClient, setHasClient] = useState(Boolean(experience?.client));
  const hasClientId = useId();
  const [isCurrent, setIsCurrent] = useState(experience ? !experience.end_date : false);
  const isCurrentId = useId();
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

  const { errors } = form.formState;
  const sections = SECTIONS.map(({ id, title, fields }) => ({
    id,
    title,
    invalid: fields.some((field) => errors[field])
  }));

  return (
    <FormSheet
      open
      sections={sections}
      onOpenChange={onOpenChange}
      title={experience ? 'Edit experience' : 'Add experience'}
      description='A position you held. Dates are month and year only.'
      submitLabel={experience ? 'Save changes' : 'Add experience'}
      isSubmitting={form.formState.isSubmitting}
      dirty={form.formState.isDirty}
      onSubmit={onSubmit}
      footerStart={<ActiveField control={form.control} name='is_active' />}
    >
      <FieldGroup className='gap-4'>
        <FormSection id='experience'>
          <TextField
            control={form.control}
            name='position'
            label='Position'
            placeholder='Senior Backend Engineer'
            required
          />

          <Controller
            control={form.control}
            name='employer_id'
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={employerId}>
                  Employer
                  <span aria-hidden className='text-destructive'>
                    *
                  </span>
                </FieldLabel>
                <CompanyCombobox
                  id={employerId}
                  value={employer}
                  onChange={(company) => {
                    setEmployer(company);
                    field.onChange(company?.id);
                  }}
                  placeholder='Who hired you'
                  invalid={fieldState.invalid}
                />
                <FieldDescription>
                  The company that hired you and paid your salary.
                </FieldDescription>
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />

          <Field orientation='horizontal'>
            <Checkbox
              id={hasClientId}
              checked={hasClient}
              onCheckedChange={(checked) => {
                setHasClient(checked);
                if (!checked) {
                  setClient(null);
                  form.setValue('client_id', null, { shouldDirty: true });
                  form.clearErrors('client_id');
                }
              }}
            />
            <div className='flex flex-col gap-0.5'>
              <FieldLabel htmlFor={hasClientId}>I worked at a client company</FieldLabel>
              <FieldDescription>
                {employer?.is_consultancy
                  ? `${employer.name} is a consultancy. Check this if you worked for one of its clients.`
                  : 'For consultancies and outsourcing, when the work happened at another company.'}
              </FieldDescription>
            </div>
          </Field>

          {hasClient && (
            <Controller
              control={form.control}
              name='client_id'
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={clientId}>
                    Client
                    <span aria-hidden className='text-destructive'>
                      *
                    </span>
                  </FieldLabel>
                  <CompanyCombobox
                    id={clientId}
                    value={client}
                    onChange={(company) => {
                      setClient(company);
                      field.onChange(company?.id ?? null);
                    }}
                    placeholder='Where the work happened'
                    invalid={fieldState.invalid}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
          )}

          {employer && (
            <FieldDescription>
              On your CV:{' '}
              <span className='text-foreground font-medium'>{companyLine(employer, client)}</span>
            </FieldDescription>
          )}

          <div className='grid gap-4 sm:grid-cols-2'>
            <SelectField
              control={form.control}
              name='employment_type'
              label='Employment type'
              options={employmentTypeOptions}
              nullable
            />
            <SelectField
              control={form.control}
              name='work_mode'
              label='Work mode'
              options={workModeOptions}
              nullable
            />
          </div>

          <SelectField
            control={form.control}
            name='area'
            label='Area'
            description='Used to compute your years of experience per area.'
            options={areaOptions}
            nullable
          />

          <div className='flex flex-col gap-3'>
            <div className='grid gap-4 sm:grid-cols-2'>
              <MonthField control={form.control} name='start_date' label='Start' required />
              <MonthField
                control={form.control}
                name='end_date'
                label='End'
                placeholder={isCurrent ? 'Present' : 'Select month'}
                disabled={isCurrent}
                clearable={false}
              />
            </div>
            <Field orientation='horizontal'>
              <Checkbox
                id={isCurrentId}
                checked={isCurrent}
                onCheckedChange={(checked) => {
                  setIsCurrent(checked);
                  if (checked) {
                    form.setValue('end_date', null, { shouldDirty: true });
                    form.clearErrors('end_date');
                  }
                }}
              />
              <FieldLabel htmlFor={isCurrentId}>I currently work here</FieldLabel>
            </Field>
          </div>

          <div className='grid gap-4 sm:grid-cols-2'>
            <TextField control={form.control} name='location_city' label='City' emptyAsNull />
            <CountryField control={form.control} name='location_country_code' label='Country' />
          </div>
        </FormSection>

        <FormSection id='description'>
          <RichTextField
            control={form.control}
            name='description'
            label='Description'
            placeholder='What the role was about.'
            className='min-h-36'
            emptyAsNull
          />

          <Controller
            control={form.control}
            name='functions'
            render={({ field, fieldState }) => (
              <ResponsibilitiesEditor
                value={field.value ?? []}
                onChange={field.onChange}
                onBlur={field.onBlur}
                error={fieldState.error}
              />
            )}
          />

          <ExperienceSkillsField
            value={skills}
            onChange={(next) => {
              setSkills(next);
              form.setValue(
                'skill_ids',
                next.map((skill) => skill.id),
                { shouldDirty: true }
              );
            }}
          />
        </FormSection>
      </FieldGroup>
    </FormSheet>
  );
}

export function AddExperienceButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Icons.add />
        Add experience
      </Button>
      {open && <ExperienceFormSheet onOpenChange={setOpen} />}
    </>
  );
}
