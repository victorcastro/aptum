'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState } from 'react';
import { useController, useForm, useWatch } from 'react-hook-form';

import { TextField } from '@/components/forms/form-fields';
import { Icons } from '@/components/icons';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field';
import { LoadingButton } from '@/components/ui/loading-button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { saveDatabase, testDatabase } from '../lib/setup-client';
import {
  databaseFormSchema,
  type DatabaseTest,
  type DatabaseValues,
  type SetupStatus
} from '../schemas/setup';
import { StepActions, StepError, StepHeading } from './step-layout';

function TestResult({ result }: { result: DatabaseTest }) {
  if (!result.ok) {
    return (
      <Alert variant='destructive'>
        <Icons.alertCircle />
        <AlertTitle>Could not connect</AlertTitle>
        <AlertDescription className='break-words'>
          {result.error ?? 'The database did not accept the connection.'}
          <Warnings warnings={result.warnings} />
        </AlertDescription>
      </Alert>
    );
  }
  return (
    <Alert>
      <Icons.circleCheck />
      <AlertTitle>Connection works</AlertTitle>
      <AlertDescription>
        <dl className='grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5'>
          <dt>PostgreSQL</dt>
          <dd className='text-foreground break-words'>{result.postgres_version ?? 'Unknown'}</dd>
          <dt>pgvector</dt>
          <dd className='text-foreground'>
            {result.vector_available ? 'Available' : 'Not available'}
          </dd>
        </dl>
        {result.has_aptum_data && (
          <p className='mt-2'>
            This database already has Aptum data. If it has users, setup connects to it and keeps
            them, without creating another administrator.
          </p>
        )}
        <Warnings warnings={result.warnings} />
      </AlertDescription>
    </Alert>
  );
}

function Warnings({ warnings }: { warnings: string[] }) {
  if (warnings.length === 0) return null;
  return (
    <div className='mt-2'>
      <div className='text-foreground font-medium'>Warnings</div>
      <ul className='list-disc pl-4'>
        {warnings.map((warning) => (
          <li key={warning}>{warning}</li>
        ))}
      </ul>
    </div>
  );
}

function keyOf(values: DatabaseValues): string {
  return values.mode === 'bundled' ? values.mode : `external ${values.url.trim()}`;
}

interface DatabaseStepProps {
  code: string;
  bundledAvailable: boolean;
  connected: boolean;
  notice: string | null;
  onSaved: (status: SetupStatus) => void;
  onKeep: () => void;
  onError: (error: unknown) => Promise<string | null>;
}

export function DatabaseStep({
  code,
  bundledAvailable,
  connected,
  notice,
  onSaved,
  onKeep,
  onError
}: DatabaseStepProps) {
  const id = useId();
  const [error, setError] = useState(notice);
  const [testing, setTesting] = useState(false);
  const [tested, setTested] = useState<{ key: string; result: DatabaseTest } | null>(null);
  const form = useForm<DatabaseValues>({
    resolver: zodResolver(databaseFormSchema),
    defaultValues: { mode: bundledAvailable ? 'bundled' : 'external', url: '' }
  });
  const { field: mode } = useController({ control: form.control, name: 'mode' });
  const url = useWatch({ control: form.control, name: 'url' });
  const saving = form.formState.isSubmitting && !testing;
  const result = tested?.key === keyOf({ mode: mode.value, url }) ? tested.result : null;

  const onTest = form.handleSubmit(async (values) => {
    setError(null);
    setTested(null);
    setTesting(true);
    try {
      setTested({ key: keyOf(values), result: await testDatabase(code, values) });
    } catch (err) {
      setError(await onError(err));
    } finally {
      setTesting(false);
    }
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      onSaved(await saveDatabase(code, values));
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
        title='Choose the database'
        description='Aptum keeps every account and CV in PostgreSQL. Moving to another database later needs a backup and restore.'
      />
      {connected && (
        <Alert>
          <Icons.info />
          <AlertTitle>A database is already connected</AlertTitle>
          <AlertDescription>
            Keep it, or choose another one below to use that one instead.
            <div className='mt-3'>
              <Button
                type='button'
                size='sm'
                variant='outline'
                disabled={saving || testing}
                onClick={onKeep}
              >
                Keep this database
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}
      <StepError title='Could not use this database' message={error} />
      <FieldSet>
        <FieldLegend variant='label'>Database</FieldLegend>
        <RadioGroup
          value={mode.value}
          onValueChange={(next) => mode.onChange(next)}
          disabled={saving || testing}
          aria-label='Database'
        >
          <Field orientation='horizontal' data-disabled={!bundledAvailable}>
            <RadioGroupItem value='bundled' id={`${id}-bundled`} disabled={!bundledAvailable} />
            <div className='flex flex-col gap-0.5'>
              <FieldLabel htmlFor={`${id}-bundled`}>Bundled database</FieldLabel>
              <FieldDescription>
                {bundledAvailable
                  ? 'The PostgreSQL that comes with Aptum. Nothing to configure.'
                  : 'Not available in this installation.'}
              </FieldDescription>
            </div>
          </Field>
          <Field orientation='horizontal'>
            <RadioGroupItem value='external' id={`${id}-external`} />
            <div className='flex flex-col gap-0.5'>
              <FieldLabel htmlFor={`${id}-external`}>External database</FieldLabel>
              <FieldDescription>Your own PostgreSQL server, with pgvector.</FieldDescription>
            </div>
          </Field>
        </RadioGroup>
      </FieldSet>
      {mode.value === 'external' && (
        <TextField
          control={form.control}
          name='url'
          label='Connection URL'
          placeholder='postgresql://user:password@host:5432/aptum'
          description='The address must be reachable from the Aptum container, where localhost is the container itself.'
          autoComplete='off'
          spellCheck={false}
          disabled={saving || testing}
          required
        />
      )}
      <div aria-live='polite'>{result && <TestResult result={result} />}</div>
      {saving && (
        <p role='status' className='text-muted-foreground text-sm'>
          Connecting and creating the tables. This can take a minute.
        </p>
      )}
      <StepActions>
        <LoadingButton
          type='button'
          variant='outline'
          loading={testing}
          disabled={saving}
          onClick={() => void onTest()}
        >
          Test connection
        </LoadingButton>
        <LoadingButton type='submit' loading={saving} disabled={testing}>
          Continue
        </LoadingButton>
      </StepActions>
    </form>
  );
}
