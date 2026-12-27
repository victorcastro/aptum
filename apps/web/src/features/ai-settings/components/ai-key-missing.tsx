'use client';

import { ExternalLink } from '@/components/external-link';
import { LoadingButton } from '@/components/ui/loading-button';
import { settingsNavItem } from '@/config/nav-config';

export function AiKeyMissing({
  isChecking,
  onCheck
}: {
  isChecking: boolean;
  onCheck: () => void;
}) {
  return (
    <div className='flex flex-col items-start gap-3'>
      <p>
        To use AI, first add your AI key in Settings. This form stays open here, so you lose
        nothing. Come back to this tab when you finish.
      </p>
      <ExternalLink href={new URL(settingsNavItem.url, window.location.origin).href}>
        Open Settings
      </ExternalLink>
      <LoadingButton type='button' variant='outline' loading={isChecking} onClick={onCheck}>
        I added my key
      </LoadingButton>
    </div>
  );
}
