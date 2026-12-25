'use client';

import { TextField } from '@/components/forms/form-fields';
import {
  EmployerField,
  EmploymentDates
} from '@/features/experiences/components/experience-fields';
import { useExperienceForm } from '@/features/experiences/hooks/use-experience-form';
import { GuideStepForm, type GuideStepProps } from './guide-step';

export function ExperienceStep({ profile, navigation }: GuideStepProps) {
  const { form, onSubmit, employer, setEmployer, isCurrent, setIsCurrent } = useExperienceForm({
    experience: profile.experiences?.[0],
    onDone: navigation.onNext,
    confirm: false
  });

  return (
    <GuideStepForm
      title='Your latest experience'
      description='Your current or most recent job. Skip it if you have not worked yet.'
      navigation={navigation}
      isSubmitting={form.formState.isSubmitting}
      dirty={form.formState.isDirty}
      onSubmit={onSubmit}
    >
      <TextField
        control={form.control}
        name='position'
        label='Position'
        placeholder='Commercial Analyst'
        required
      />
      <EmployerField control={form.control} employer={employer} onChange={setEmployer} />
      <EmploymentDates form={form} isCurrent={isCurrent} onCurrentChange={setIsCurrent} />
    </GuideStepForm>
  );
}
