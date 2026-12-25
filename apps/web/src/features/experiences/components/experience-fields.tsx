'use client';

import { useId } from 'react';
import { Controller, type UseFormReturn } from 'react-hook-form';

import { MonthField } from '@/components/forms/form-fields';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { CompanyCombobox } from '@/features/companies/components/company-combobox';
import type { CompanyOption } from '@/features/companies/lib/company';
import type { ExperienceFormInput, ExperienceFormValues } from '../schemas/experience';

type ExperienceForm = UseFormReturn<ExperienceFormInput, unknown, ExperienceFormValues>;

export function EmployerField({
  control,
  employer,
  onChange
}: {
  control: ExperienceForm['control'];
  employer: CompanyOption | null;
  onChange: (company: CompanyOption | null) => void;
}) {
  const id = useId();
  return (
    <Controller
      control={control}
      name='employer_id'
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={id}>
            Employer
            <span aria-hidden className='text-destructive'>
              *
            </span>
          </FieldLabel>
          <CompanyCombobox
            id={id}
            value={employer}
            onChange={(company) => {
              onChange(company);
              field.onChange(company?.id);
            }}
            placeholder='Who hired you'
            invalid={fieldState.invalid}
          />
          <FieldDescription>The company that hired you and paid your salary.</FieldDescription>
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  );
}

export function EmploymentDates({
  form,
  isCurrent,
  onCurrentChange
}: {
  form: ExperienceForm;
  isCurrent: boolean;
  onCurrentChange: (isCurrent: boolean) => void;
}) {
  const id = useId();
  return (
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
          id={id}
          checked={isCurrent}
          onCheckedChange={(checked) => {
            onCurrentChange(checked);
            if (checked) {
              form.setValue('end_date', null, { shouldDirty: true });
              form.clearErrors('end_date');
            }
          }}
        />
        <FieldLabel htmlFor={id}>I currently work here</FieldLabel>
      </Field>
    </div>
  );
}
