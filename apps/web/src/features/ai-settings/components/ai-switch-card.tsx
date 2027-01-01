'use client';

import { useMutation } from '@tanstack/react-query';
import { useId } from 'react';
import { toast } from 'sonner';

import { Card, CardContent } from '@/components/ui/card';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { errorMessage } from '@/lib/api/errors';
import { switchMyAi } from '@/lib/api/generated/endpoints/users/users';
import type { AiSettingsRead } from '@/lib/api/generated/models';
import { useStoreAiSettings } from '../hooks/use-store-ai-settings';
import { aiStatus } from '../lib/ai-status';

const DESCRIPTION = {
  missing: 'Add your API key below to turn it on.',
  off: 'It is off and its options are hidden. Your key stays saved and nothing is sent.',
  ready: 'It reviews your CV, improves your texts and imports your files, only when you ask.'
};

export function AiSwitchCard({ settings }: { settings: AiSettingsRead }) {
  const id = useId();
  const store = useStoreAiSettings();
  const status = aiStatus(settings);
  const toggle = useMutation({
    mutationFn: (next: boolean) => switchMyAi({ is_enabled: next }),
    onSuccess: store,
    onError: (error) => void toast.error(errorMessage(error, 'Could not change it'))
  });
  return (
    <Card>
      <CardContent>
        <Field orientation='horizontal'>
          <div className='flex flex-1 flex-col gap-0.5'>
            <FieldLabel htmlFor={id}>Use the assistant</FieldLabel>
            <FieldDescription id={`${id}-help`}>{DESCRIPTION[status]}</FieldDescription>
          </div>
          <Switch
            id={id}
            aria-describedby={`${id}-help`}
            checked={status === 'ready'}
            disabled={status === 'missing' || toggle.isPending}
            onCheckedChange={(next) => toggle.mutate(next)}
          />
        </Field>
      </CardContent>
    </Card>
  );
}
