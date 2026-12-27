'use client';

import { useId } from 'react';

import { RichText } from '@/components/rich-text';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet
} from '@/components/ui/field';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import type { TextKind, TextLanguage } from '@/lib/api/generated/models';
import { joinedText, MAX_CURRENT_TEXT_LENGTH } from '../lib/text-improvement';

const PROMPTS: Record<TextKind, { label: string; placeholder: string }> = {
  summary: {
    label: 'What do you do, and what are you good at?',
    placeholder: 'I have worked in shops for years. I look after customers and the till.'
  },
  experience_description: {
    label: 'What was this job about?',
    placeholder: 'I ran the store room of a small shop and ordered what was missing.'
  },
  responsibilities: {
    label: 'What did you do in this job?',
    placeholder: 'I served customers, closed the till and trained new people.'
  },
  project_description: {
    label: 'What is this project, and what did you do in it?',
    placeholder: 'A website for a local bakery. I built the page for orders.'
  }
};

const LANGUAGES: ReadonlyArray<{ value: TextLanguage; label: string }> = [
  { value: 'es', label: 'Spanish' },
  { value: 'en', label: 'English' }
];

interface DescribeStepProps {
  kind: TextKind;
  current: readonly string[];
  providerName: string;
  description: string;
  language: TextLanguage;
  error?: string;
  disabled: boolean;
  onDescription: (description: string) => void;
  onLanguage: (language: TextLanguage) => void;
}

export function DescribeStep({
  kind,
  current,
  providerName,
  description,
  language,
  error,
  disabled,
  onDescription,
  onLanguage
}: DescribeStepProps) {
  const id = useId();
  const { label, placeholder } = PROMPTS[kind];
  const currentText = joinedText(current);

  return (
    <>
      <p>
        What you write, your current text and details such as the position, the company and your
        target role are sent to {providerName}, your AI provider, which charges you for it.
      </p>
      {currentText && (
        <section aria-labelledby={`${id}-current`} className='bg-muted/50 rounded-lg p-3'>
          <h3 id={`${id}-current`} className='mb-1 font-medium'>
            Your current text
          </h3>
          <CurrentText kind={kind} current={current} />
          {currentText.length > MAX_CURRENT_TEXT_LENGTH && (
            <p className='mt-2 font-medium'>
              It is very long. Only its first {MAX_CURRENT_TEXT_LENGTH} characters are used.
            </p>
          )}
        </section>
      )}
      <Field data-invalid={Boolean(error)}>
        <FieldLabel htmlFor={`${id}-description`}>
          {currentText ? `${label} (optional)` : label}
        </FieldLabel>
        <FieldDescription id={`${id}-help`}>
          {currentText
            ? 'Add anything that is missing. Leave it blank to only improve your current text.'
            : 'Use your own words, in any language. Do not worry about how it sounds.'}
        </FieldDescription>
        <Textarea
          id={`${id}-description`}
          className='max-h-64 min-h-28'
          placeholder={placeholder}
          value={description}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-help`}
          onChange={(event) => onDescription(event.target.value)}
        />
        <FieldError errors={[error ? { message: error } : undefined]} />
      </Field>
      <FieldSet className='gap-2'>
        <FieldLegend id={`${id}-language`} variant='label'>
          Language of the new text
        </FieldLegend>
        <RadioGroup
          className='flex gap-6'
          aria-labelledby={`${id}-language`}
          value={language}
          disabled={disabled}
          onValueChange={onLanguage}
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
    </>
  );
}

export function CurrentText({ kind, current }: { kind: TextKind; current: readonly string[] }) {
  if (kind !== 'responsibilities') {
    return (
      <p className='wrap-anywhere'>
        <RichText text={joinedText(current)} />
      </p>
    );
  }
  return (
    <ul className='list-disc space-y-1 pl-5 wrap-anywhere'>
      {current
        .filter((item) => item.trim())
        .map((item, index) => (
          <li key={`${index}-${item}`}>
            <RichText text={item} />
          </li>
        ))}
    </ul>
  );
}
