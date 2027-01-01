'use client';

import Link from 'next/link';
import { useId, useState } from 'react';

import { Icons, type Icon } from '@/components/icons';
import { features } from '@/config/features';
import { useAiAccess } from '@/features/ai-settings/hooks/use-ai-access';
import { AI_KEY_PATH } from '@/features/ai-settings/lib/ai-key-link';
import { ImportCvDialog } from '@/features/cv-import/components/import-cv-dialog';
import type { CVRead } from '@/lib/api/generated/models';
import { cn } from '@/lib/utils';

function StartOption({
  icon: OptionIcon,
  title,
  description,
  usesAi = false,
  href,
  disabled = false,
  onSelect
}: {
  icon: Icon;
  title: string;
  description: string;
  usesAi?: boolean;
  href?: string;
  disabled?: boolean;
  onSelect: () => void;
}) {
  const id = useId();
  const shared = {
    'aria-labelledby': `${id}-title`,
    'aria-describedby': `${id}-description`,
    className:
      'disabled:cursor-default disabled:opacity-60 bg-card text-card-foreground hover:border-primary/60 hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-ring/50 flex w-full cursor-pointer flex-col items-center gap-4 rounded-xl border p-8 text-center transition-colors outline-none focus-visible:ring-3 sm:w-80'
  };
  const content = (
    <>
      <span
        className={cn(
          'flex size-12 items-center justify-center rounded-full',
          usesAi
            ? 'bg-linear-to-r from-violet-500/15 to-fuchsia-500/15 text-violet-700 dark:from-violet-500/25 dark:to-fuchsia-500/20 dark:text-violet-300'
            : 'bg-muted text-muted-foreground'
        )}
      >
        <OptionIcon aria-hidden className='size-6' />
      </span>
      <span className='flex flex-col gap-1'>
        <span id={`${id}-title`} className='text-base font-medium'>
          {title}
        </span>
        <span id={`${id}-description`} className='text-muted-foreground text-sm text-balance'>
          {description}
        </span>
      </span>
    </>
  );
  return href ? (
    <Link href={href} {...shared}>
      {content}
    </Link>
  ) : (
    <button type='button' disabled={disabled} onClick={onSelect} {...shared}>
      {content}
    </button>
  );
}

const IMPORT_TEXT = {
  missing: 'AI reads your file. Add your own API key first.',
  off: 'AI reads your file. Turn on the AI Assistant first.'
};

export function CvStart({ cv, onManual }: { cv: CVRead; onManual: () => void }) {
  const [importing, setImporting] = useState(false);
  const { status } = useAiAccess();
  const needsSettings = status === 'missing' || status === 'off';

  return (
    <div className='mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-8 py-8'>
      <div className='flex flex-col gap-2 text-center'>
        <h1 className='text-2xl font-semibold tracking-tight text-balance'>Start your CV</h1>
        <p className='text-muted-foreground text-sm'>You can change everything later.</p>
      </div>
      <div className='flex w-full flex-col justify-center gap-4 sm:flex-row'>
        {features.cvImport && (
          <StartOption
            icon={Icons.upload}
            title='Import your CV'
            description={
              needsSettings
                ? IMPORT_TEXT[status]
                : 'Start from a file you already have. AI reads it for you.'
            }
            usesAi
            href={needsSettings ? AI_KEY_PATH : undefined}
            disabled={status === 'loading'}
            onSelect={() => setImporting(true)}
          />
        )}
        <StartOption
          icon={Icons.edit}
          title='Enter it manually'
          description='Begin with the essentials, in three short steps.'
          onSelect={onManual}
        />
      </div>
      {importing && <ImportCvDialog cvId={cv.id} onClose={() => setImporting(false)} />}
    </div>
  );
}
