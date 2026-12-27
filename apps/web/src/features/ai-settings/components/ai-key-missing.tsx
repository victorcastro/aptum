'use client';

import { Icons } from '@/components/icons';
import { buttonVariants } from '@/components/ui/button';
import { LoadingButton } from '@/components/ui/loading-button';
import { AI_KEY_PATH } from '../lib/ai-key-link';

export function AiKeyMissing({
  isChecking,
  onCheck
}: {
  isChecking: boolean;
  onCheck: () => void;
}) {
  return (
    <div className='flex flex-col items-start gap-3'>
      <p>You need your own API key to use AI.</p>
      <div className='flex flex-wrap gap-2'>
        <a
          href={AI_KEY_PATH}
          target='_blank'
          rel='noopener noreferrer'
          className={buttonVariants()}
        >
          Add API key
          <Icons.externalLink aria-hidden />
          <span className='sr-only'>(opens in a new tab)</span>
        </a>
        <LoadingButton type='button' variant='ghost' loading={isChecking} onClick={onCheck}>
          Check again
        </LoadingButton>
      </div>
    </div>
  );
}
