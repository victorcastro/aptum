'use client';

import { Icons } from '@/components/icons';
import { RowActions } from '@/components/section/row-actions';
import { LanguageFormSheet } from '@/features/languages/components/language-form-sheet';
import { useLanguageLevelLabel } from '@/features/languages/hooks/use-language-catalog';
import { deleteLanguage } from '@/lib/api/generated/endpoints/cvs/cvs';
import type { LanguageRead } from '@/lib/api/generated/models';
import { SectionCard } from './section-card';

function LanguageEntries({ languages }: { languages: LanguageRead[] }) {
  const levelLabel = useLanguageLevelLabel();
  return (
    <ul className='flex flex-col gap-2'>
      {languages.map((language) => (
        <li key={language.id} className='flex items-center gap-2'>
          <div className='flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2'>
            <span className='font-medium'>
              {language.language_name || (
                <span className='text-muted-foreground'>Unnamed language</span>
              )}
            </span>
            <span className='text-muted-foreground text-sm'>
              {levelLabel(language.proficiency)}
            </span>
          </div>
          <RowActions
            noun='language'
            label={language.language_name || 'Unnamed language'}
            onDelete={() => deleteLanguage(language.id)}
            renderEdit={(onOpenChange) => (
              <LanguageFormSheet language={language} onOpenChange={onOpenChange} />
            )}
          />
        </li>
      ))}
    </ul>
  );
}

export function LanguagesSection({
  languages,
  onAdd
}: {
  languages: LanguageRead[];
  onAdd: () => void;
}) {
  return (
    <SectionCard
      section='languages'
      title='Languages'
      icon={Icons.languages}
      isEmpty={languages.length === 0}
      emptyText='Add the languages you speak.'
      onAdd={onAdd}
      addLabel='Add language'
    >
      <LanguageEntries languages={languages} />
    </SectionCard>
  );
}
