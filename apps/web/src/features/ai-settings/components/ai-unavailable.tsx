'use client';

import { Icons } from '@/components/icons';
import { buttonVariants } from '@/components/ui/button';
import { LoadingButton } from '@/components/ui/loading-button';
import { AI_KEY_PATH } from '../lib/ai-key-link';
import { AI_UNAVAILABLE } from '../lib/ai-status';

export function AiUnavailable({
  reason,
  isChecking,
  onCheck
}: {
  reason: keyof typeof AI_UNAVAILABLE;
  isChecking: boolean;
  onCheck: () => void;
}) {
  const { text, action } = AI_UNAVAILABLE[reason];
  return (
    <div className='flex flex-col items-start gap-3'>
      <p>{text}</p>
      <div className='flex flex-wrap gap-2'>
        <a
          href={AI_KEY_PATH}
          target='_blank'
          rel='noopener noreferrer'
          className={buttonVariants()}
        >
          {action}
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
