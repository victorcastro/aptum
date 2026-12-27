'use client';

import { useId, useState } from 'react';
import { toast } from 'sonner';

import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const DEMO_PASSWORD = 'aptum-local-demo';

const DEMO_GROUPS = [
  {
    role: 'Admin',
    password: DEMO_PASSWORD,
    accounts: [{ email: 'admin@aptum.test', detail: 'Has every permission, 2 CVs' }]
  },
  {
    role: 'Moderator',
    password: DEMO_PASSWORD,
    accounts: [{ email: 'moderator@aptum.test', detail: 'Cleans up the shared catalogs' }]
  },
  {
    role: 'Catalog editor',
    password: DEMO_PASSWORD,
    accounts: [
      { email: 'editor@aptum.test', detail: 'Custom role: only fixes skills and industries' }
    ]
  },
  {
    role: 'User',
    password: DEMO_PASSWORD,
    accounts: [
      { email: 'user@aptum.test', detail: '3 CVs' },
      { email: 'candidate@aptum.test', detail: '2 CVs' },
      { email: 'inactive@aptum.test', detail: 'Deactivated: cannot sign in' }
    ]
  }
];

function CopyButton({ value, text, label }: { value: string; text: string; label: string }) {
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
      variant='outline'
      size='xs'
      className='w-22 justify-start'
      aria-label={copied ? 'Copied' : label}
      onClick={() => void copy()}
    >
      {copied ? <Icons.check /> : <Icons.copy />}
      {copied ? 'Copied' : text}
    </Button>
  );
}

function DemoGroup({ role, password, accounts }: (typeof DEMO_GROUPS)[number]) {
  const headingId = useId();

  return (
    <div
      role='group'
      aria-labelledby={headingId}
      className='flex flex-col gap-2 border-t px-(--card-spacing) pt-2.5'
    >
      <h3 id={headingId} className='text-sm font-semibold'>
        {role}
      </h3>
      <ul className='flex flex-col gap-2'>
        {accounts.map(({ email, detail }) => (
          <li key={email} className='flex items-start justify-between gap-2'>
            <div className='min-w-0'>
              <p className='truncate select-all'>{email}</p>
              <p className='text-muted-foreground text-xs'>{detail}</p>
            </div>
            <CopyButton value={email} text='Email' label={`Copy email ${email}`} />
          </li>
        ))}
      </ul>
      <div className='flex items-center justify-between gap-2'>
        <p className='flex min-w-0 items-center gap-1.5'>
          <Icons.lock aria-hidden className='text-muted-foreground size-3.5 shrink-0' />
          <span className='sr-only'>Password:</span>
          <code className='truncate text-xs select-all'>{password}</code>
        </p>
        <CopyButton value={password} text='Password' label={`Copy password for ${role}`} />
      </div>
    </div>
  );
}

export function DemoAccounts() {
  return (
    <aside
      aria-label='Demo accounts'
      className='w-full max-w-sm lg:fixed lg:top-1/2 lg:right-4 lg:max-h-[calc(100svh-8rem)] lg:w-72 lg:-translate-y-1/2 lg:overflow-y-auto xl:w-80'
    >
      <Card size='sm'>
        <CardHeader>
          <CardTitle role='heading' aria-level={2}>
            Demo accounts
          </CardTitle>
          <CardDescription>Only shown in development.</CardDescription>
        </CardHeader>
        <CardContent className='flex flex-col gap-3 px-0'>
          {DEMO_GROUPS.map((group) => (
            <DemoGroup key={group.role} {...group} />
          ))}
        </CardContent>
      </Card>
    </aside>
  );
}
