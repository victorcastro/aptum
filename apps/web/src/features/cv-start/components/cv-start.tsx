'use client';

import { useId, useState } from 'react';

import { Icons, type Icon } from '@/components/icons';
import { features } from '@/config/features';
import { ImportCvDialog } from '@/features/cv-import/components/import-cv-dialog';
import type { ProfileRead } from '@/lib/api/generated/models';

function StartOption({
  icon: OptionIcon,
  title,
  description,
  onSelect
}: {
  icon: Icon;
  title: string;
  description: string;
  onSelect: () => void;
}) {
  const id = useId();
  return (
    <button
      type='button'
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      onClick={onSelect}
      className='bg-card text-card-foreground hover:border-primary/60 hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-ring/50 flex w-full cursor-pointer flex-col items-center gap-4 rounded-xl border p-8 text-center transition-colors outline-none focus-visible:ring-3 sm:w-80'
    >
      <span className='bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-full'>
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
    </button>
  );
}

export function CvStart({ profile, onManual }: { profile: ProfileRead; onManual: () => void }) {
  const [importing, setImporting] = useState(false);

  return (
    <div className='mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-8 py-8'>
      <div className='flex flex-col gap-2 text-center'>
        <h1 className='text-2xl font-semibold tracking-tight text-balance'>
          How do you want to start your CV?
        </h1>
        <p className='text-muted-foreground text-sm'>You can change everything later.</p>
      </div>
      <div className='flex w-full flex-col justify-center gap-4 sm:flex-row'>
        {features.cvImport && (
          <StartOption
            icon={Icons.upload}
            title='Import your CV'
            description='Start from a file you already have.'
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
      {importing && <ImportCvDialog profile={profile} onClose={() => setImporting(false)} />}
    </div>
  );
}
