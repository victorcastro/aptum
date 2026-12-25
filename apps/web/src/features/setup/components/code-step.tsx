'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { TextField } from '@/components/forms/form-fields';
import { LoadingButton } from '@/components/ui/loading-button';
import { SETUP_CODE_COMMAND } from '../lib/constants';
import { verifyCode } from '../lib/setup-client';
import { codeFormSchema, type CodeValues } from '../schemas/setup';
import { StepActions, StepError, StepHeading } from './step-layout';

function Code({ children }: { children: React.ReactNode }) {
  return <code className='bg-muted text-foreground rounded px-1 py-0.5 text-xs'>{children}</code>;
}

interface CodeStepProps {
  preparesDatabase: boolean;
  notice: string | null;
  onVerified: (code: string) => Promise<void>;
  onError: (error: unknown) => Promise<string | null>;
}

export function CodeStep({ preparesDatabase, notice, onVerified, onError }: CodeStepProps) {
  const [error, setError] = useState(notice);
  const form = useForm<CodeValues>({
    resolver: zodResolver(codeFormSchema),
    defaultValues: { code: '' }
  });

  const onSubmit = form.handleSubmit(async ({ code }) => {
    setError(null);
    try {
      await verifyCode(code);
      await onVerified(code);
    } catch (err) {
      setError(await onError(err));
    }
  });

  return (
    <form
      method='post'
      noValidate
      onSubmit={(event) => void onSubmit(event)}
      className='flex flex-col gap-4'
    >
      <StepHeading
        title='Enter the setup code'
        description='It proves that this Aptum is yours, so nobody else can take it first.'
      />
      <StepError title='Could not continue' message={error} />
      <div className='text-muted-foreground text-sm'>
        <p>Where to find it:</p>
        <ul className='list-disc pl-4'>
          <li>
            In Dokploy, open Aptum and its Environment tab. Copy the value of{' '}
            <Code>APTUM_SETUP_CODE</Code>.
          </li>
          <li>
            On your computer, run <Code>{SETUP_CODE_COMMAND}</Code>.
          </li>
        </ul>
      </div>
      <TextField
        control={form.control}
        name='code'
        label='Setup code'
        autoComplete='off'
        spellCheck={false}
        required
      />
      {preparesDatabase && form.formState.isSubmitting && (
        <p role='status' className='text-muted-foreground text-sm'>
          Preparing Aptum. This can take a minute.
        </p>
      )}
      <StepActions>
        <LoadingButton type='submit' loading={form.formState.isSubmitting}>
          Continue
        </LoadingButton>
      </StepActions>
    </form>
  );
}
