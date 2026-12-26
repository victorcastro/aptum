'use client';

import { useState } from 'react';
import { toast } from 'sonner';

import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const DEMO_PASSWORD = 'aptum-local-demo';

const DEMO_ACCOUNTS = [
  { email: 'admin@aptum.test', profile: 'Admin, 2 CVs' },
  { email: 'moderator@aptum.test', profile: 'Moderator' },
  { email: 'editor@aptum.test', profile: 'Catalog editor (custom role)' },
  { email: 'user@aptum.test', profile: 'User, 3 CVs' },
  { email: 'candidate@aptum.test', profile: 'User, 2 CVs' },
  { email: 'inactive@aptum.test', profile: 'User, deactivated' }
];

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy. Select the text instead.');
    }
  };

  return (
    <Button
      type='button'
      variant='ghost'
      size='icon-sm'
      aria-label={copied ? 'Copied' : label}
      onClick={() => void copy()}
    >
      {copied ? <Icons.check /> : <Icons.copy />}
    </Button>
  );
}

function CopyRow({ title, value, label }: { title: string; value: string; label: string }) {
  return (
    <li className='flex items-center justify-between gap-2'>
      <div className='min-w-0'>
        <p className='text-muted-foreground text-xs'>{title}</p>
        <p className='truncate text-sm select-all'>{value}</p>
      </div>
      <CopyButton value={value} label={label} />
    </li>
  );
}

export function DemoAccounts() {
  return (
    <aside
      aria-label='Demo accounts'
      className='w-full max-w-sm lg:fixed lg:top-1/2 lg:right-4 lg:max-h-[calc(100svh-8rem)] lg:w-72 lg:-translate-y-1/2 lg:overflow-y-auto'
    >
      <Card size='sm'>
        <CardHeader>
          <CardTitle>Demo accounts</CardTitle>
          <CardDescription>Only shown in development.</CardDescription>
        </CardHeader>
        <CardContent className='flex flex-col gap-3'>
          <ul className='border-b border-dashed pb-3'>
            <CopyRow title='Password for all' value={DEMO_PASSWORD} label='Copy the password' />
          </ul>
          <ul className='flex flex-col gap-2'>
            {DEMO_ACCOUNTS.map(({ email, profile }) => (
              <CopyRow key={email} title={profile} value={email} label={`Copy ${email}`} />
            ))}
          </ul>
        </CardContent>
      </Card>
    </aside>
  );
}
