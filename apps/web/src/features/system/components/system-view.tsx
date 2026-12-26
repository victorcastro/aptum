'use client';

import { useState } from 'react';
import { toast } from 'sonner';

import { Icons } from '@/components/icons';
import { SectionLoadError } from '@/components/section/section-table';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { useReadSystemInfo } from '@/lib/api/generated/endpoints/admin/admin';
import {
  systemDetailsText,
  systemSections,
  usedPercent,
  type SystemSection
} from '../lib/system-details';

function CopyDetailsButton({ sections }: { sections: SystemSection[] }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(systemDetailsText(sections));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy the details. Select them on the page instead.');
    }
  };

  return (
    <Button variant='outline' size='sm' onClick={() => void copy()}>
      {copied ? <Icons.check /> : <Icons.copy />}
      {copied ? 'Copied' : 'Copy details'}
    </Button>
  );
}

function SectionCard({
  section,
  children
}: {
  section: SystemSection;
  children?: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{section.title}</CardTitle>
        <CardDescription>{section.description}</CardDescription>
      </CardHeader>
      <CardContent className='flex flex-col gap-4'>
        {children}
        <dl className='divide-y'>
          {section.details.map(({ label, value }) => (
            <div key={label} className='flex justify-between gap-4 py-2 first:pt-0 last:pb-0'>
              <dt className='text-muted-foreground shrink-0'>{label}</dt>
              <dd className='min-w-0 text-right break-words tabular-nums'>{value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

export function SystemView() {
  const info = useReadSystemInfo({ query: { staleTime: 0 } });

  if (info.isPending) return <Skeleton aria-label='Loading' className='h-96 w-full max-w-6xl' />;
  if (info.isError) {
    return <SectionLoadError error={info.error} onRetry={() => void info.refetch()} />;
  }

  const { storage } = info.data;
  const sections = systemSections(info.data, {
    address: window.location.origin,
    publicVersion: process.env.NEXT_PUBLIC_APP_VERSION ?? '',
    webVersion: process.env.NEXT_PUBLIC_WEB_VERSION ?? ''
  });

  return (
    <div className='flex max-w-6xl flex-col gap-4'>
      <div className='flex flex-wrap justify-end gap-2'>
        <Button
          variant='outline'
          size='sm'
          disabled={info.isFetching}
          onClick={() => void info.refetch()}
        >
          <Icons.refresh />
          Refresh
        </Button>
        <CopyDetailsButton sections={sections} />
      </div>
      <div className='grid items-start gap-4 lg:grid-cols-2'>
        {sections.map((section) => (
          <SectionCard key={section.title} section={section}>
            {section.title === 'Storage' && storage && (
              <Progress aria-label='Disk used' value={usedPercent(storage)} />
            )}
          </SectionCard>
        ))}
      </div>
    </div>
  );
}
