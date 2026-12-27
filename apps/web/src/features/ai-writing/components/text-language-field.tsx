'use client';

import { useId } from 'react';

import { Field, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import type { TextLanguage } from '@/lib/api/generated/models';

const LANGUAGES: ReadonlyArray<{ value: TextLanguage; label: string }> = [
  { value: 'es', label: 'Spanish' },
  { value: 'en', label: 'English' }
];

interface TextLanguageFieldProps {
  label: string;
  value: TextLanguage;
  disabled: boolean;
  onChange: (language: TextLanguage) => void;
}

export function TextLanguageField({ label, value, disabled, onChange }: TextLanguageFieldProps) {
  const id = useId();
  return (
    <FieldSet className='gap-2'>
      <FieldLegend id={`${id}-language`} variant='label'>
        {label}
      </FieldLegend>
      <RadioGroup
        className='flex gap-6'
        aria-labelledby={`${id}-language`}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
      >
        {LANGUAGES.map((option) => (
          <Field key={option.value} orientation='horizontal' className='w-auto'>
            <RadioGroupItem id={`${id}-${option.value}`} value={option.value} />
            <FieldLabel htmlFor={`${id}-${option.value}`} className='font-normal'>
              {option.label}
            </FieldLabel>
          </Field>
        ))}
      </RadioGroup>
    </FieldSet>
  );
}
