'use client';

import { useState } from 'react';

import { Icons } from '@/components/icons';
import { LoadingButton } from '@/components/ui/loading-button';

export function RetryButton() {
  const [retrying, setRetrying] = useState(false);
  return (
    <LoadingButton
      type='button'
      loading={retrying}
      onClick={() => {
        setRetrying(true);
        window.location.reload();
      }}
    >
      <Icons.refresh />
      Try again
    </LoadingButton>
  );
}
