'use client';

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';

import { AlertModal } from '@/components/modal/alert-modal';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadingButton } from '@/components/ui/loading-button';
import { errorMessage } from '@/lib/api/errors';
import { deleteMyAiSettings, saveMyAiSettings } from '@/lib/api/generated/endpoints/users/users';
import type { AiSettingsRead } from '@/lib/api/generated/models';
import { useStoreAiSettings } from '../hooks/use-store-ai-settings';
import { AI_KEY_ANCHOR } from '../lib/ai-key-link';
import { hasConnection, type SavedConnection } from '../lib/ai-status';
import { providerName } from '../schemas/ai-settings';
import { AiKeyForm } from './ai-key-form';
import { AiSettingsError } from './ai-settings-error';

const NO_SETTINGS: AiSettingsRead = {
  provider: null,
  model: null,
  api_key_hint: null,
  is_enabled: false
};

function SavedKey({
  saved: { provider, model, api_key_hint: hint },
  onReplace
}: {
  saved: SavedConnection;
  onReplace: () => void;
}) {
  const store = useStoreAiSettings();
  const [isRemoving, setIsRemoving] = useState(false);
  const name = providerName(provider);
  const test = useMutation({
    mutationFn: () => saveMyAiSettings({ provider, model }),
    onSuccess: (settings) => {
      store(settings);
      toast.success(`The connection with ${name} works`);
    }
  });
  const remove = useMutation({
    mutationFn: () => deleteMyAiSettings(),
    onSuccess: () => {
      store(NO_SETTINGS);
      toast.success('API key removed');
    },
    onError: (error) => void toast.error(errorMessage(error, 'Could not remove the API key')),
    onSettled: () => setIsRemoving(false)
  });
  return (
    <section aria-label='Saved connection' className='flex flex-col gap-4'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <p className='font-medium'>{name}</p>
          <p className='text-muted-foreground'>
            API key <span aria-hidden>••••</span>
            <span className='sr-only'>ending in </span>
            <span className='font-mono'>{hint}</span>
          </p>
        </div>
        <div className='flex flex-wrap gap-2'>
          <LoadingButton
            type='button'
            variant='outline'
            size='sm'
            loading={test.isPending}
            onClick={() => test.mutate()}
          >
            Test connection
          </LoadingButton>
          <Button
            type='button'
            variant='outline'
            size='sm'
            disabled={test.isPending}
            onClick={onReplace}
          >
            Replace key
          </Button>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            className='text-destructive hover:text-destructive dark:hover:text-destructive'
            disabled={test.isPending}
            onClick={() => setIsRemoving(true)}
          >
            Remove key
          </Button>
        </div>
      </div>
      {test.isError && (
        <AiSettingsError title='The connection does not work' detail={errorMessage(test.error)} />
      )}
      <p className='text-muted-foreground text-xs'>
        Testing sends one tiny request to the model, charged by {name}.
      </p>
      <AlertModal
        isOpen={isRemoving}
        onClose={() => setIsRemoving(false)}
        onConfirm={() => remove.mutate()}
        loading={remove.isPending}
        title='Remove the API key?'
        description='The AI options are hidden until you save a key again. To stop for a while, turn the assistant off instead.'
        confirmLabel='Remove key'
      />
    </section>
  );
}

export function AiConnectionCard({ settings }: { settings: AiSettingsRead }) {
  const store = useStoreAiSettings();
  const [isReplacing, setIsReplacing] = useState(false);
  return (
    <Card id={AI_KEY_ANCHOR} className='scroll-mt-20'>
      <CardHeader>
        <CardTitle>Connection</CardTitle>
        <CardDescription>
          The AI provider that the assistant uses, with your own key.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {hasConnection(settings) && !isReplacing ? (
          <SavedKey saved={settings} onReplace={() => setIsReplacing(true)} />
        ) : (
          <AiKeyForm
            saved={settings}
            onSaved={(next) => {
              store(next);
              setIsReplacing(false);
              toast.success('The key works and is saved');
            }}
            onCancel={isReplacing ? () => setIsReplacing(false) : undefined}
          />
        )}
      </CardContent>
    </Card>
  );
}
