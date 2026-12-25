'use client';

import { Button } from '@/components/ui/button';
import { gaId, setConsent } from '@/lib/analytics';
import { useAnalyticsConsent } from './use-analytics-consent';

export function CookieConsentBanner() {
  const consent = useAnalyticsConsent();
  if (!gaId() || consent !== null) return null;

  return (
    <div
      role='region'
      aria-label='Cookie consent'
      className='bg-background fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-xl flex-col gap-3 rounded-xl border p-4 shadow-lg sm:flex-row sm:items-center'
    >
      <p className='text-muted-foreground flex-1 text-sm'>
        We use Google Analytics to understand how Aptum is used. Analytics cookies are only stored
        if you accept, and nothing is used for ads. You can change this later in Settings.
      </p>
      <div className='flex shrink-0 gap-2'>
        <Button variant='outline' size='sm' onClick={() => setConsent('denied')}>
          Reject
        </Button>
        <Button size='sm' onClick={() => setConsent('granted')}>
          Accept
        </Button>
      </div>
    </div>
  );
}
