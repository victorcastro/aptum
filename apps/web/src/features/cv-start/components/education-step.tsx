'use client';

import { NumberField, TextField } from '@/components/forms/form-fields';
import { DegreeField } from '@/features/educations/components/degree-field';
import { useEducationForm } from '@/features/educations/hooks/use-education-form';
import { MAX_YEAR, MIN_YEAR } from '@/features/educations/schemas/education';
import { GuideStepForm, type GuideStepProps } from './guide-step';

export function EducationStep({ profile, navigation }: GuideStepProps) {
  const { form, onSubmit } = useEducationForm({
    education: profile.educations?.[0],
    onDone: navigation.onNext,
    confirm: false
  });

  return (
    <GuideStepForm
      title='Your education'
      description='Your most recent studies. You can add more later.'
      navigation={navigation}
      isSubmitting={form.formState.isSubmitting}
      dirty={form.formState.isDirty}
      onSubmit={onSubmit}
    >
      <TextField control={form.control} name='institution' label='Institution' required />
      <DegreeField control={form.control} name='degree_id' label='Degree' required />
      <TextField
        control={form.control}
        name='field_of_study'
        label='Field of study'
        placeholder='Business Administration'
        emptyAsNull
      />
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
    </GuideStepForm>
  );
}
