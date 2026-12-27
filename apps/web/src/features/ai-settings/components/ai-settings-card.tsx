'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';

import { SelectField, TextField } from '@/components/forms/form-fields';
import { Icons } from '@/components/icons';
import { AlertModal } from '@/components/modal/alert-modal';
import { SectionLoadError } from '@/components/section/section-table';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldGroup } from '@/components/ui/field';
import { InputGroupButton } from '@/components/ui/input-group';
import { LoadingButton } from '@/components/ui/loading-button';
import { Skeleton } from '@/components/ui/skeleton';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { errorMessage } from '@/lib/api/errors';
import {
  getReadMyAiSettingsQueryKey,
  listMyAiModels,
  saveMyAiSettings,
  useDeleteMyAiSettings,
  useReadMyAiSettings
} from '@/lib/api/generated/endpoints/users/users';
import type { AiModel, AiSettingsRead } from '@/lib/api/generated/models';
import { AI_KEY_ANCHOR } from '../lib/ai-key-link';
import { AI_PROVIDERS, aiSettingsSchema, type AiSettingsValues } from '../schemas/ai-settings';

const NO_SETTINGS: AiSettingsRead = {
  provider: null,
  model: null,
  api_key_hint: null
};

interface LoadedModels {
  source: string;
  models: AiModel[];
}

const sourceOf = (provider: string, apiKey: string) => `${provider} ${apiKey.trim()}`;

function AiSettingsForm({ saved }: { saved: AiSettingsRead }) {
  const queryClient = useQueryClient();
  const remove = useDeleteMyAiSettings();
  const [error, setError] = useState<{ title: string; detail: string } | null>(null);
  const [loaded, setLoaded] = useState<LoadedModels | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const KeyIcon = showKey ? Icons.eyeOff : Icons.eye;
  const form = useForm<AiSettingsValues>({
    resolver: zodResolver(aiSettingsSchema),
    defaultValues: {
      provider: saved.provider ?? 'openai',
      api_key: '',
      model: saved.model ?? ''
    }
  });
  useUnsavedChanges(form.formState.isDirty);
  const { setFocus } = form;
  useEffect(() => {
    if (window.location.hash === `#${AI_KEY_ANCHOR}`) setFocus('api_key');
  }, [setFocus]);
  const [selected, apiKey] = useWatch({
    control: form.control,
    name: ['provider', 'api_key']
  });
  const provider = AI_PROVIDERS.find((option) => option.value === saved.provider);
  const usesSavedKey = selected === saved.provider;
  const keyKept = usesSavedKey && !replacing;
  const models = loaded?.source === sourceOf(selected, apiKey) ? loaded.models : null;
  const savedModelGone =
    models !== null && usesSavedKey && !models.some((model) => model.id === saved.model);

  const onSubmit = form.handleSubmit(async ({ provider: chosen, api_key, model }) => {
    setError(null);
    if (!api_key && chosen !== saved.provider) {
      form.setError('api_key', { message: 'Enter your API key' }, { shouldFocus: true });
      return;
    }
    const key = api_key || undefined;
    let available = models;
    let choice = model;

    if (!available) {
      try {
        const list = await listMyAiModels({ provider: chosen, api_key: key });
        if (list.models.length === 0) {
          setError({
            title: 'Could not test the connection',
            detail: 'This key has no models available.'
          });
          return;
        }
        const keepsSaved = chosen === saved.provider;
        const stillThere = list.models.some((item) => item.id === saved.model);
        choice = (keepsSaved ? (stillThere ? saved.model : '') : list.preselected) ?? '';
        available = list.models;
        form.setValue('model', choice, { shouldDirty: true });
        setLoaded({ source: sourceOf(chosen, api_key), models: available });
        if (!choice) return;
      } catch (err) {
        setError({
          title: 'Could not test the connection',
          detail: errorMessage(err)
        });
        return;
      }
    }

    if (!choice) {
      form.setError('model', { message: 'Choose a model from the list' });
      return;
    }
    try {
      const next = await saveMyAiSettings({
        provider: chosen,
        model: choice,
        api_key: key
      });
      queryClient.setQueryData(getReadMyAiSettingsQueryKey(), next);
    } catch (err) {
      setError({ title: 'Could not save', detail: errorMessage(err) });
      return;
    }
    form.reset({ provider: chosen, api_key: '', model: choice });
    setLoaded({ source: sourceOf(chosen, ''), models: available });
    setShowKey(false);
    setReplacing(false);
    toast.success('Connection works; AI settings saved');
  });

  const onRemove = () =>
    remove.mutate(undefined, {
      onSuccess: () => {
        queryClient.setQueryData(getReadMyAiSettingsQueryKey(), NO_SETTINGS);
        form.reset({ provider: 'openai', api_key: '', model: '' });
        setLoaded(null);
        setError(null);
        setReplacing(false);
        toast.success('API key removed');
      },
      onError: (err) => void toast.error(errorMessage(err, 'Could not remove the API key')),
      onSettled: () => setConfirming(false)
    });

  const onCancelReplace = () => {
    form.resetField('api_key');
    setShowKey(false);
    setReplacing(false);
    setError(null);
  };

  return (
    <form
      method='post'
      noValidate
      onSubmit={(event) => void onSubmit(event)}
      className='flex flex-col gap-4'
    >
      {error && (
        <Alert variant='destructive'>
          <Icons.alertCircle />
          <AlertTitle>{error.title}</AlertTitle>
          <AlertDescription>{error.detail}</AlertDescription>
        </Alert>
      )}
      {provider && (
        <section aria-label='Saved connection' className='bg-muted/40 rounded-lg border p-4'>
          <div className='flex min-h-7 flex-wrap items-center justify-between gap-2'>
            <Badge variant='secondary'>
              <Icons.circleCheck />
              Saved
            </Badge>
            {keyKept && (
              <Button type='button' variant='outline' size='sm' onClick={() => setReplacing(true)}>
                Replace key
              </Button>
            )}
          </div>
          <dl className='mt-3 grid gap-3 text-sm sm:grid-cols-3'>
            <div>
              <dt className='text-muted-foreground text-xs'>Provider</dt>
              <dd className='font-medium'>{provider.label}</dd>
            </div>
            <div className='min-w-0'>
              <dt className='text-muted-foreground text-xs'>Model</dt>
              <dd className='font-mono break-all'>{saved.model}</dd>
            </div>
            <div>
              <dt className='text-muted-foreground text-xs'>API key</dt>
              <dd className='font-mono'>
                <span aria-hidden='true'>••••••••</span>
                <span className='sr-only'>ending in </span>
                {saved.api_key_hint}
              </dd>
            </div>
          </dl>
        </section>
      )}
      <FieldGroup>
        <SelectField
          control={form.control}
          name='provider'
          label='Provider'
          options={AI_PROVIDERS}
          required
        />
        {!keyKept && (
          <div className='flex flex-col items-start gap-1'>
            <TextField
              control={form.control}
              name='api_key'
              label={usesSavedKey ? 'New API key' : 'API key'}
              type={showKey ? 'text' : 'password'}
              autoComplete='off'
              autoCapitalize='none'
              endAddon={
                <InputGroupButton
                  size='icon-xs'
                  aria-label={showKey ? 'Hide API key' : 'Show API key'}
                  onClick={() => setShowKey((shown) => !shown)}
                >
                  <KeyIcon />
                </InputGroupButton>
              }
              spellCheck={false}
              description={
                usesSavedKey
                  ? 'Your current key stays until you save.'
                  : 'Create it on your provider’s website. The provider bills you for its use.'
              }
              required={!usesSavedKey}
              autoFocus={replacing}
            />
            {usesSavedKey && (
              <Button
                type='button'
                variant='link'
                size='sm'
                className='px-0'
                onClick={onCancelReplace}
              >
                Keep the current key
              </Button>
            )}
          </div>
        )}
        {models && (
          <SelectField
            control={form.control}
            name='model'
            label='Model'
            options={models.map((model) => ({
              value: model.id,
              label: model.name,
              keywords: model.id
            }))}
            placeholder='Choose a model'
            searchPlaceholder='Search models'
            searchable
            required
          />
        )}
      </FieldGroup>
      {savedModelGone && (
        <Alert>
          <Icons.info />
          <AlertTitle>Choose another model</AlertTitle>
          <AlertDescription>{saved.model} is no longer available with your key.</AlertDescription>
        </Alert>
      )}
      <p className='text-muted-foreground text-xs'>
        Saving sends one tiny test request to the model, billed by your provider.
      </p>
      <div className='flex flex-wrap justify-end gap-2'>
        {provider && (
          <Button
            type='button'
            variant='outline'
            size='lg'
            className='text-destructive hover:text-destructive dark:hover:text-destructive'
            onClick={() => setConfirming(true)}
          >
            <Icons.trash />
            Remove key
          </Button>
        )}
        <LoadingButton type='submit' size='lg' loading={form.formState.isSubmitting}>
          <Icons.save />
          Save
        </LoadingButton>
      </div>
      <AlertModal
        isOpen={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={onRemove}
        loading={remove.isPending}
        title='Remove the API key?'
        description='AI features stop working for your account until you save a key again.'
        confirmLabel='Remove key'
      />
    </form>
  );
}

export function AiSettingsCard() {
  const settings = useReadMyAiSettings();

  return (
    <Card id={AI_KEY_ANCHOR} className='scroll-mt-20'>
      <CardHeader>
        <CardTitle>AI assistant</CardTitle>
        <CardDescription>
          Your own API key for the AI features. It is stored encrypted and never shown again.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {settings.isPending && <Skeleton className='h-32 w-full' />}
        {settings.isError && !settings.data && (
          <SectionLoadError error={settings.error} onRetry={() => void settings.refetch()} />
        )}
        {settings.data && <AiSettingsForm saved={settings.data} />}
      </CardContent>
    </Card>
  );
}
