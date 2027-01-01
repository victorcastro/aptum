'use client';

import { SectionLoadError } from '@/components/section/section-table';
import { Skeleton } from '@/components/ui/skeleton';
import { useReadMyAiSettings } from '@/lib/api/generated/endpoints/users/users';
import { hasConnection } from '../lib/ai-status';
import { AiConnectionCard } from './ai-connection-card';
import { AiModelCard } from './ai-model-card';
import { AiSwitchCard } from './ai-switch-card';

export function AiAssistantView() {
  const { data, error, isPending, refetch } = useReadMyAiSettings();

  return (
    <div className='grid max-w-3xl items-start gap-4'>
      {isPending && (
        <Skeleton className='h-72 w-full rounded-xl' role='status' aria-label='Loading' />
      )}
      {error !== null && !data && <SectionLoadError error={error} onRetry={() => void refetch()} />}
      {data && (
        <>
          <AiSwitchCard settings={data} />
          <AiConnectionCard settings={data} />
          {hasConnection(data) && <AiModelCard key={data.provider} saved={data} />}
        </>
      )}
    </div>
  );
}
