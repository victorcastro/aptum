'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { TextField } from '@/components/forms/form-fields';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { PASSWORD_HINT } from '@/features/auth/schemas/auth';
import { adminFormSchema, type AdminValues } from '../schemas/setup';
import { StepActions, StepError, StepHeading } from './step-layout';

interface AdminStepProps {
  defaultValues: AdminValues;
  rejection: string | null;
  databaseShown: boolean;
  onDatabase: ((values: AdminValues) => void) | null;
  onSubmit: (values: AdminValues) => void;
}

export function AdminStep({
  defaultValues,
  rejection,
  databaseShown,
  onDatabase,
  onSubmit
}: AdminStepProps) {
  const form = useForm<AdminValues>({ resolver: zodResolver(adminFormSchema), defaultValues });

  return (
    <form
      method='post'
      noValidate
      onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
      className='flex flex-col gap-4'
    >
      <StepHeading
        title='Create your account'
        description='You sign in with it, and it can create accounts for other people.'
      />
      <StepError title='Check these details' message={rejection} />
      <FieldGroup>
        <div className='grid gap-5 sm:grid-cols-2'>
          <TextField
            control={form.control}
            name='first_name'
            label='First name'
            autoComplete='given-name'
            required
          />
          <TextField
            control={form.control}
            name='last_name'
            label='Last name'
            autoComplete='family-name'
            required
          />
        </div>
        <TextField
          control={form.control}
          name='email'
          label='Email'
          type='email'
          autoComplete='username'
          description='Only to sign in. Aptum does not send emails.'
          required
        />
        <TextField
          control={form.control}
          name='password'
          label='Password'
          type='password'
          autoComplete='new-password'
          description={PASSWORD_HINT}
          required
        />
        <TextField
          control={form.control}
          name='confirm_password'
          label='Confirm password'
          type='password'
          autoComplete='new-password'
          required
        />
      </FieldGroup>
      <StepActions>
        {onDatabase && (
          <Button
            type='button'
            variant={databaseShown ? 'outline' : 'ghost'}
            onClick={() => onDatabase(form.getValues())}
          >
            {databaseShown ? 'Back' : 'Use my own database'}
          </Button>
        )}
        <Button type='submit'>Continue</Button>
      </StepActions>
    </form>
  );
}
