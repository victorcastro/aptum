'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useId, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { SelectField, TextField } from '@/components/forms/form-fields';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { InputGroupButton } from '@/components/ui/input-group';
import { LoadingButton } from '@/components/ui/loading-button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { errorMessage } from '@/lib/api/errors';
import { listMyAiModels, saveMyAiSettings } from '@/lib/api/generated/endpoints/users/users';
import type { AiModel, AiSettingsRead } from '@/lib/api/generated/models';
import { AI_KEY_ANCHOR } from '../lib/ai-key-link';
import {
  AI_PROVIDERS,
  aiKeySchema,
  modelOptions,
  providerName,
  type AiKeyValues
} from '../schemas/ai-settings';
import { AiSettingsError, type AiFailure } from './ai-settings-error';

interface TestedKey {
  source: string;
  models: AiModel[];
}

const sourceOf = (provider: string, apiKey: string) => `${provider} ${apiKey.trim()}`;

interface AiKeyFormProps {
  saved: AiSettingsRead;
  onSaved: (settings: AiSettingsRead) => void;
  onCancel?: () => void;
}

export function AiKeyForm({ saved, onSaved, onCancel }: AiKeyFormProps) {
  const id = useId();
  const [failure, setFailure] = useState<AiFailure | null>(null);
  const [tested, setTested] = useState<TestedKey | null>(null);
  const [showsKey, setShowsKey] = useState(false);
  const KeyIcon = showsKey ? Icons.eyeOff : Icons.eye;
  const form = useForm<AiKeyValues>({
    resolver: zodResolver(aiKeySchema),
    defaultValues: { provider: saved.provider ?? 'openai', api_key: '', model: '' }
  });
  const { isDirty, isSubmitting } = form.formState;
  useUnsavedChanges(isDirty);
  const { setFocus } = form;
  const isReplacing = onCancel !== undefined;
  useEffect(() => {
    if (isReplacing || window.location.hash === `#${AI_KEY_ANCHOR}`) setFocus('api_key');
  }, [setFocus, isReplacing]);

  const [provider, apiKey] = useWatch({ control: form.control, name: ['provider', 'api_key'] });
  const models = tested?.source === sourceOf(provider, apiKey) ? tested.models : null;
  const chosen = AI_PROVIDERS.find(({ value }) => value === provider);

  const test = async ({ provider: tried, api_key: key }: AiKeyValues) => {
    try {
      const list = await listMyAiModels({ provider: tried, api_key: key });
      if (list.models.length === 0) {
        setFailure({ title: 'This key does not work', detail: 'It has no models available.' });
        return;
      }
      const keepsModel =
        tried === saved.provider && list.models.some((model) => model.id === saved.model);
      form.setValue('model', (keepsModel ? saved.model : list.preselected) ?? '');
      form.clearErrors('model');
      setTested({ source: sourceOf(tried, key), models: list.models });
    } catch (error) {
      setFailure({ title: 'This key does not work', detail: errorMessage(error) });
    }
  };

  const save = async (values: AiKeyValues) => {
    if (!values.model) {
      form.setError('model', { message: 'Choose a model from the list' });
      return;
    }
    try {
      onSaved(await saveMyAiSettings(values));
    } catch (error) {
      setFailure({ title: 'Could not save', detail: errorMessage(error) });
    }
  };

  const submit = form.handleSubmit((values) => {
    setFailure(null);
    return models ? save(values) : test(values);
  });

  return (
    <form
      method='post'
      noValidate
      onSubmit={(event) => void submit(event)}
      className='flex flex-col gap-5'
    >
      <FieldGroup>
        <Controller
          control={form.control}
          name='provider'
          render={({ field }) => (
            <Field>
              <span id={`${id}-provider`} className='text-sm font-medium'>
                Provider
              </span>
              <RadioGroup
                aria-labelledby={`${id}-provider`}
                value={field.value}
                onValueChange={field.onChange}
                disabled={isSubmitting}
                className='grid-cols-2 sm:grid-cols-4'
              >
                {AI_PROVIDERS.map(({ value, label, product }) => (
                  <FieldLabel
                    key={value}
                    htmlFor={`${id}-${value}`}
                    className='hover:bg-muted/50 flex w-full cursor-pointer items-start justify-between gap-2 rounded-lg border p-3 transition-colors'
                  >
                    <span className='flex min-w-0 flex-col'>
                      <span className='font-medium'>{label}</span>
                      {product !== label && (
                        <span className='text-muted-foreground text-xs font-normal'>{product}</span>
                      )}
                    </span>
                    <RadioGroupItem id={`${id}-${value}`} value={value} aria-label={label} />
                  </FieldLabel>
                ))}
              </RadioGroup>
            </Field>
          )}
        />
        <div className='flex flex-col items-start gap-2'>
          <TextField
            control={form.control}
            name='api_key'
            label='API key'
            type={showsKey ? 'text' : 'password'}
            autoComplete='off'
            autoCapitalize='none'
            spellCheck={false}
            placeholder='Paste your key here'
            disabled={isSubmitting}
            required
            endAddon={
              <InputGroupButton
                size='icon-xs'
                aria-label={showsKey ? 'Hide API key' : 'Show API key'}
                onClick={() => setShowsKey((shown) => !shown)}
              >
                <KeyIcon />
              </InputGroupButton>
            }
          />
          {chosen && (
            <a
              href={chosen.keysUrl}
              target='_blank'
              rel='noopener noreferrer'
              className='text-primary inline-flex items-center gap-1 text-sm hover:underline'
            >
              Get a key from {chosen.label}
              <Icons.externalLink aria-hidden className='size-3.5' />
              <span className='sr-only'>(opens in a new tab)</span>
            </a>
          )}
        </div>
        {models && (
          <>
            <p
              role='status'
              className='flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400'
            >
              <Icons.circleCheck aria-hidden className='size-4 shrink-0' />
              The key works. Now choose the model.
            </p>
            <SelectField
              control={form.control}
              name='model'
              label='Model'
              options={modelOptions(models)}
              placeholder='Choose a model'
              searchPlaceholder='Search models'
              disabled={isSubmitting}
              searchable
              required
            />
          </>
        )}
      </FieldGroup>
      {failure && <AiSettingsError {...failure} />}
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <p className='text-muted-foreground max-w-prose flex-1 basis-60 text-xs'>
          {models
            ? `Saving sends one tiny test to the model, charged by ${providerName(provider)}.`
            : 'Your key is saved encrypted and never shown again. Your provider charges you for its use.'}
        </p>
        <div className='flex gap-2'>
          {onCancel && (
            <Button type='button' variant='outline' disabled={isSubmitting} onClick={onCancel}>
              Cancel
            </Button>
          )}
          <LoadingButton type='submit' loading={isSubmitting}>
            {models ? 'Save' : 'Test key'}
          </LoadingButton>
        </div>
      </div>
    </form>
  );
}
