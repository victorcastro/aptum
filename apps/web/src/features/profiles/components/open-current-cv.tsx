'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';

import { SectionLoadError } from '@/components/section/section-table';
import { Skeleton } from '@/components/ui/skeleton';
import { useReadMyProfile } from '@/lib/api/generated/endpoints/profile/profile';
import { cvPath } from '@/lib/profile/paths';

export function OpenCurrentCv() {
  const router = useRouter();
  const query = useSearchParams().toString();
  const { data: current, error, refetch } = useReadMyProfile();
  const id = current?.id;

  useEffect(() => {
    if (id) router.replace(`${cvPath(id)}${query ? `?${query}` : ''}`);
  }, [id, query, router]);

  if (error && !current) {
    return <SectionLoadError error={error} onRetry={() => void refetch()} />;
  }
  return <Skeleton role='status' aria-label='Opening your CV' className='h-44 w-full rounded-xl' />;
}
