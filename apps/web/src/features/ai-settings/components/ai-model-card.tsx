'use client';

import { useMutation } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { toast } from 'sonner';

import { OptionCombobox } from '@/components/forms/option-combobox';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { LoadingButton } from '@/components/ui/loading-button';
import { errorMessage } from '@/lib/api/errors';
import { listMyAiModels, saveMyAiSettings } from '@/lib/api/generated/endpoints/users/users';
import type { AiModel } from '@/lib/api/generated/models';
import { useStoreAiSettings } from '../hooks/use-store-ai-settings';
import type { SavedConnection } from '../lib/ai-status';
import { modelOptions } from '../schemas/ai-settings';
import { AiSettingsError } from './ai-settings-error';

export function AiModelCard({ saved: { provider, model } }: { saved: SavedConnection }) {
  const id = useId();
  const store = useStoreAiSettings();
  const [models, setModels] = useState<AiModel[] | null>(null);
  const [choice, setChoice] = useState<string | null>(null);
  const isGone = models !== null && !models.some((item) => item.id === model);

  const change = useMutation({
    mutationFn: (next: string) => saveMyAiSettings({ provider, model: next }),
    onSuccess: (settings) => {
      store(settings);
      setModels(null);
      toast.success('Model changed');
    }
  });
  const load = useMutation({
    mutationFn: () => listMyAiModels({ provider }),
    onSuccess: (list) => {
      change.reset();
      setModels(list.models);
      setChoice(list.models.some((item) => item.id === model) ? model : null);
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Model</CardTitle>
        <CardDescription>
          Larger models usually write better, and they are slower and cost more.
        </CardDescription>
      </CardHeader>
      <CardContent className='flex flex-col gap-4'>
        {models ? (
          <>
            <Field>
              <FieldLabel htmlFor={id}>Choose the model</FieldLabel>
              <OptionCombobox
                id={id}
                value={choice}
                options={modelOptions(models)}
                onChange={setChoice}
                placeholder='Choose a model'
                searchPlaceholder='Search models'
                disabled={change.isPending}
              />
              {isGone && (
                <FieldDescription>{model} is no longer available with your key.</FieldDescription>
              )}
            </Field>
            {change.isError && (
              <AiSettingsError
                title='Could not use this model'
                detail={errorMessage(change.error)}
              />
            )}
            <div className='flex flex-wrap items-center justify-between gap-3'>
              <p className='text-muted-foreground flex-1 basis-52 text-xs'>
                The model is tested with one tiny request before it is saved.
              </p>
              <div className='flex gap-2'>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  disabled={change.isPending}
                  onClick={() => setModels(null)}
                >
                  Cancel
                </Button>
                <LoadingButton
                  type='button'
                  size='sm'
                  loading={change.isPending}
                  disabled={!choice || choice === model}
                  onClick={() => choice && change.mutate(choice)}
                >
                  Use this model
                </LoadingButton>
              </div>
            </div>
          </>
        ) : (
          <div className='flex flex-wrap items-center justify-between gap-3'>
            <p className='min-w-0 font-mono break-all'>{model}</p>
            <LoadingButton
              type='button'
              variant='outline'
              size='sm'
              loading={load.isPending}
              onClick={() => load.mutate()}
            >
              Change model
            </LoadingButton>
          </div>
        )}
        {load.isError && (
          <AiSettingsError title='Could not load the models' detail={errorMessage(load.error)} />
        )}
      </CardContent>
    </Card>
  );
}
