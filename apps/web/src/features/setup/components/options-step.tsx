'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { SwitchField, TextField } from '@/components/forms/form-fields';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { LoadingButton } from '@/components/ui/loading-button';
import { optionsFormSchema, type OptionsValues } from '../schemas/setup';
import { StepActions, StepError, StepHeading } from './step-layout';

interface OptionsStepProps {
  defaultValues: OptionsValues;
  onBack: (values: OptionsValues) => void;
  onInstall: (values: OptionsValues) => Promise<string | null>;
}

export function OptionsStep({ defaultValues, onBack, onInstall }: OptionsStepProps) {
  const [error, setError] = useState<string | null>(null);
  const form = useForm<OptionsValues>({ resolver: zodResolver(optionsFormSchema), defaultValues });
  const installing = form.formState.isSubmitting;

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    setError(await onInstall(values));
  });

  return (
    <form
      method='post'
      noValidate
      onSubmit={(event) => void onSubmit(event)}
      className='flex flex-col gap-4'
    >
      <StepHeading title='Options' description='The last details before installing.' />
      <StepError title='Could not install Aptum' message={error} />
      <FieldGroup>
        <TextField
          control={form.control}
          name='installation_name'
          label='Name of your Aptum'
          description='Shown on the sign-in page and in the sidebar.'
          autoComplete='organization'
          disabled={installing}
          required
        />
        <SwitchField
          control={form.control}
          name='install_demo'
          label='Add a sample CV'
          description='An example to look around, separate from your own CV. You can delete it later.'
          disabled={installing}
        />
      </FieldGroup>
      {installing && (
        <p role='status' className='text-muted-foreground text-sm'>
          Installing Aptum. Keep this page open.
        </p>
      )}
      <StepActions>
        <Button
          type='button'
          variant='outline'
          disabled={installing}
          onClick={() => onBack(form.getValues())}
        >
          Back
        </Button>
        <LoadingButton type='submit' loading={installing} loadingLabel='Installing…'>
          Install
        </LoadingButton>
      </StepActions>
    </form>
  );
}
