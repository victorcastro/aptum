'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import type * as z from 'zod';

import { TextField } from '@/components/forms/form-fields';
import { useSaveProfile } from '@/features/profile/hooks/use-profile';
import { identityFormSchema } from '@/features/profile/schemas/profile';
import { GuideStepForm, type GuideStepProps } from './guide-step';

const basicsFormSchema = identityFormSchema.pick({
  first_name: true,
  last_name: true,
  headline: true,
  contact_email: true
});

type BasicsInput = z.input<typeof basicsFormSchema>;
type BasicsValues = z.output<typeof basicsFormSchema>;

export function BasicsStep({ profile, navigation }: GuideStepProps) {
  const save = useSaveProfile('Header', navigation.onNext, false);
  const form = useForm<BasicsInput, unknown, BasicsValues>({
    resolver: zodResolver(basicsFormSchema),
    defaultValues: {
      first_name: profile.first_name,
      last_name: profile.last_name,
      headline: profile.headline,
      contact_email: profile.contact_email
    }
  });
  const { isDirty, isSubmitting } = form.formState;

  return (
    <GuideStepForm
      title='About you'
      description='These details go at the top of your CV.'
      navigation={navigation}
      isSubmitting={isSubmitting}
      dirty={isDirty}
      onSubmit={form.handleSubmit((values) => (isDirty ? save(values) : navigation.onNext()))}
    >
      <div className='grid gap-4 sm:grid-cols-2'>
        <TextField
          control={form.control}
          name='first_name'
          label='First name'
          autoComplete='given-name'
          emptyAsNull
        />
        <TextField
          control={form.control}
          name='last_name'
          label='Last name'
          autoComplete='family-name'
          emptyAsNull
        />
      </div>
      <TextField
        control={form.control}
        name='headline'
        label='Headline'
        placeholder='Commercial Analyst'
        description='Your profession or the job you are looking for.'
        emptyAsNull
      />
      <TextField
        control={form.control}
        name='contact_email'
        label='Contact email'
        type='email'
        autoComplete='email'
        description='Shown on your CV. It can differ from your login email.'
        emptyAsNull
      />
    </GuideStepForm>
  );
}
