'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Icons } from '@/components/icons';
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

export function SessionExpiredNotice() {
  const expired = useSearchParams().get('reason') === 'expired';
  const [dismissed, setDismissed] = useState(false);
  if (!expired || dismissed) return null;

  return (
    <Alert className='max-w-sm'>
      <Icons.info />
      <AlertTitle>Session expired</AlertTitle>
      <AlertDescription>Sign in again to continue.</AlertDescription>
      <AlertAction>
        <Button
          type='button'
          variant='ghost'
          size='icon-sm'
          aria-label='Dismiss'
          onClick={() => setDismissed(true)}
        >
          <Icons.close />
        </Button>
      </AlertAction>
    </Alert>
  );
}
