'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { ActiveField, SelectField } from '@/components/forms/form-fields';
import { Icons } from '@/components/icons';
import type { FormFocus } from '@/components/section/form-focus';
import { FormSheet } from '@/components/section/form-sheet';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { useSectionSave } from '@/features/cvs/hooks/use-current-cv';
import { addLanguage, updateLanguage } from '@/lib/api/generated/endpoints/cvs/cvs';
import type { LanguageRead } from '@/lib/api/generated/models';
import { languageLevelLabel, useLanguageLevels, useLanguages } from '../hooks/use-language-catalog';
import {
  languageFormSchema,
  type LanguageFormInput,
  type LanguageFormValues
} from '../schemas/language';

interface LanguageFormSheetProps {
  language?: LanguageRead;
  focus?: FormFocus;
  onOpenChange: (open: boolean) => void;
}

export function LanguageFormSheet({ language, focus, onOpenChange }: LanguageFormSheetProps) {
  const save = useSectionSave('Language', () => onOpenChange(false));
  const languages = useLanguages();
  const levels = useLanguageLevels();

  const form = useForm<LanguageFormInput, unknown, LanguageFormValues>({
    resolver: zodResolver(languageFormSchema),
    defaultValues: language
      ? {
          language_code: language.language_code,
          proficiency: language.proficiency,
          is_active: language.is_active
        }
      : { language_code: '', is_active: true }
  });

  const proficiency = useWatch({ control: form.control, name: 'proficiency' });
  const selectedLevel = levels.data?.find((level) => level.code === proficiency);

  const languageOptions = (languages.data ?? []).map((option) => ({
    value: option.code,
    label: option.name
  }));
  const levelOptions = (levels.data ?? []).map((level) => ({
    value: level.code,
    label: languageLevelLabel(level)
  }));

  const onSubmit = form.handleSubmit((values) => {
    if (!language) return save('added', () => addLanguage(values));
    const changes = {
      ...(values.proficiency !== language.proficiency && { proficiency: values.proficiency }),
      ...(values.is_active !== language.is_active && { is_active: values.is_active })
    };
    return save('updated', async () => {
      if (Object.keys(changes).length > 0) await updateLanguage(language.id, changes);
    });
  });

  return (
    <FormSheet
      open
      focus={focus}
      onOpenChange={onOpenChange}
      title={language ? 'Edit language' : 'Add language'}
      description='A language you speak and how well you speak it.'
      submitLabel={language ? 'Save changes' : 'Add language'}
      isSubmitting={form.formState.isSubmitting}
      dirty={form.formState.isDirty}
      onSubmit={onSubmit}
      footerStart={<ActiveField control={form.control} name='is_active' />}
    >
      <FieldGroup>
        <SelectField
          control={form.control}
          name='language_code'
          label='Language'
          options={languageOptions}
          searchable
          placeholder={languages.isPending ? 'Loading languages…' : 'Select a language'}
          description={
            language ? 'To change the language, delete this entry and add a new one.' : undefined
          }
          disabled={language !== undefined || languages.isPending}
          required
        />
        <SelectField
          control={form.control}
          name='proficiency'
          label='Proficiency'
          options={levelOptions}
          placeholder={levels.isPending ? 'Loading levels…' : 'Select a level'}
          description={selectedLevel?.description}
          disabled={levels.isPending}
          required
        />
      </FieldGroup>
    </FormSheet>
  );
}

export function AddLanguageButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Icons.add />
        Add language
      </Button>
      {open && <LanguageFormSheet onOpenChange={setOpen} />}
    </>
  );
}
