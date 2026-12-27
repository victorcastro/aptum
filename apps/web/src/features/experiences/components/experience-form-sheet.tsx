'use client';

import { useId, useState } from 'react';
import { Controller } from 'react-hook-form';

import {
  ActiveField,
  CountryField,
  RichTextField,
  SelectField,
  TextField
} from '@/components/forms/form-fields';
import { Icons } from '@/components/icons';
import type { FormFocus } from '@/components/section/form-focus';
import { FormSection } from '@/components/section/form-sections';
import { FormSheet } from '@/components/section/form-sheet';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { ImproveTextButton } from '@/features/ai-writing/components/improve-text-button';
import { CompanyCombobox } from '@/features/companies/components/company-combobox';
import type { ExperienceRead } from '@/lib/api/generated/models';
import {
  EMPLOYMENT_TYPE_LABELS,
  EXPERIENCE_AREA_LABELS,
  WORK_MODE_LABELS,
  toOptions
} from '@/lib/labels';
import { companyLine } from '../lib/company-line';
import { useExperienceForm } from '../hooks/use-experience-form';
import { EmployerField, EmploymentDates } from './experience-fields';
import { ExperienceSkillsField } from './experience-skills-field';
import { ResponsibilitiesEditor } from './responsibilities-editor';
import type { ExperienceFormInput } from '../schemas/experience';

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

interface ExperienceFormSheetProps {
  experience?: ExperienceRead;
  focus?: FormFocus;
  onOpenChange: (open: boolean) => void;
}

export function ExperienceFormSheet({ experience, focus, onOpenChange }: ExperienceFormSheetProps) {
  const clientId = useId();
  const hasClientId = useId();
  const {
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
  } = useExperienceForm({ experience, onDone: () => onOpenChange(false) });

  const [hasNewText, setHasNewText] = useState(false);
  const writingContext = () => ({
    role: form.getValues('position'),
    organization: employer && companyLine(employer, client)
  });

  const { errors } = form.formState;
  const sections = SECTIONS.map(({ id, title, fields }) => ({
    id,
    title,
    fields,
    invalid: fields.some((field) => errors[field])
  }));

  return (
    <FormSheet
      open
      sections={sections}
      focus={focus}
      onOpenChange={onOpenChange}
      title={experience ? 'Edit experience' : 'Add experience'}
      description='A position you held. Dates are month and year only.'
      submitLabel={experience ? 'Save changes' : 'Add experience'}
      isSubmitting={form.formState.isSubmitting}
      dirty={form.formState.isDirty}
      hasNewText={hasNewText}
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

          <EmployerField control={form.control} employer={employer} onChange={setEmployer} />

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

          <EmploymentDates form={form} isCurrent={isCurrent} onCurrentChange={setIsCurrent} />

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
            action={
              <ImproveTextButton
                kind='experience_description'
                label='Description'
                highlighted={focus?.textKind === 'experience_description'}
                getSource={() => ({
                  ...writingContext(),
                  current: [form.getValues('description') ?? '']
                })}
                onUse={([text]) => {
                  form.setValue('description', text, { shouldDirty: true });
                  setHasNewText(true);
                }}
              />
            }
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
                action={
                  <ImproveTextButton
                    kind='responsibilities'
                    label='Responsibilities'
                    highlighted={focus?.textKind === 'responsibilities'}
                    getSource={() => ({
                      ...writingContext(),
                      current: form.getValues('functions') ?? []
                    })}
                    onUse={(items) => {
                      form.setValue('functions', items, { shouldDirty: true });
                      form.clearErrors('functions');
                      setHasNewText(true);
                    }}
                  />
                }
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
