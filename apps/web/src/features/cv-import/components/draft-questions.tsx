'use client';

import { useEffect, useId, useRef } from 'react';

import { MonthPicker } from '@/components/month-picker';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldDescription, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import type { ImportQuestion } from '@/lib/api/generated/models';
import type { DraftAnswers } from '../lib/cv-draft';

const ANSWER_MAX_LENGTH = 200;
const MAX_RADIO_OPTIONS = 7;
const CONTROL = '[role="radio"], [role="combobox"], input[aria-describedby], button';

interface AnswerProps {
  question: ImportQuestion;
  value: string;
  onChange: (value: string) => void;
}

function RadioAnswer({ question, value, onChange }: AnswerProps) {
  const id = useId();
  return (
    <FieldSet className='gap-2' aria-describedby={`${id}-reason`}>
      <FieldLegend id={`${id}-legend`} variant='label'>
        {question.text}
      </FieldLegend>
      <FieldDescription id={`${id}-reason`}>{question.reason}</FieldDescription>
      <RadioGroup
        aria-labelledby={`${id}-legend`}
        value={value}
        onValueChange={(next) => onChange(String(next))}
      >
        {question.options.map((option, index) => (
          <Field key={option.value} orientation='horizontal'>
            <RadioGroupItem id={`${id}-${index}`} value={option.value} />
            <FieldLabel htmlFor={`${id}-${index}`} className='font-normal'>
              {option.label}
            </FieldLabel>
          </Field>
        ))}
      </RadioGroup>
      {value && (
        <Button
          variant='link'
          size='sm'
          className='self-start px-0'
          aria-label={`Clear answer to: ${question.text}`}
          onClick={() => onChange('')}
        >
          Clear answer
        </Button>
      )}
    </FieldSet>
  );
}

function SelectAnswer({ question, value, onChange }: AnswerProps) {
  const id = useId();
  const items = [{ value: null, label: 'Leave blank' }, ...question.options];
  return (
    <Field>
      <FieldLabel htmlFor={id}>{question.text}</FieldLabel>
      <FieldDescription id={`${id}-reason`}>{question.reason}</FieldDescription>
      <Select items={items} value={value || null} onValueChange={(next) => onChange(next ?? '')}>
        <SelectTrigger id={id} className='w-full' aria-describedby={`${id}-reason`}>
          <SelectValue placeholder='Choose one' />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          <SelectGroup>
            {items.map((item) => (
              <SelectItem key={String(item.value)} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  );
}

function MonthAnswer({ question, value, onChange }: AnswerProps) {
  const id = useId();
  return (
    <Field>
      <FieldLabel id={`${id}-label`} htmlFor={id}>
        {question.text}
      </FieldLabel>
      <FieldDescription id={`${id}-reason`}>{question.reason}</FieldDescription>
      <MonthPicker
        id={id}
        aria-labelledby={`${id}-label ${id}`}
        aria-describedby={`${id}-reason`}
        value={value || null}
        onChange={(next) => onChange(next ?? '')}
      />
      {question.options.map((option) => (
        <Field key={option.value} orientation='horizontal'>
          <Checkbox
            id={`${id}-${option.value}`}
            aria-describedby={`${id}-label`}
            checked={value === option.value}
            onCheckedChange={(checked) => onChange(checked ? option.value : '')}
          />
          <FieldLabel htmlFor={`${id}-${option.value}`} className='font-normal'>
            {option.label}
          </FieldLabel>
        </Field>
      ))}
    </Field>
  );
}

function TextAnswer({ question, value, onChange }: AnswerProps) {
  const id = useId();
  return (
    <Field>
      <FieldLabel htmlFor={id}>{question.text}</FieldLabel>
      <FieldDescription id={`${id}-reason`}>{question.reason}</FieldDescription>
      <Input
        id={id}
        value={value}
        maxLength={ANSWER_MAX_LENGTH}
        autoComplete='off'
        aria-describedby={`${id}-reason`}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

function Answer(props: AnswerProps) {
  const { kind, options } = props.question;
  if (kind === 'month') return <MonthAnswer {...props} />;
  if (kind === 'text') return <TextAnswer {...props} />;
  if (options.length > MAX_RADIO_OPTIONS) return <SelectAnswer {...props} />;
  return <RadioAnswer {...props} />;
}

function QuestionField({ isTarget, ...props }: AnswerProps & { isTarget: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isTarget) return;
    const control = ref.current?.querySelector<HTMLElement>(CONTROL);
    control?.focus();
    control?.scrollIntoView?.({ block: 'nearest' });
  }, [isTarget]);

  return (
    <div ref={ref}>
      <Answer {...props} />
    </div>
  );
}

interface DraftQuestionsProps {
  questions: ImportQuestion[];
  answers: DraftAnswers;
  targetId?: string;
  onAnswer: (questionId: string, value: string) => void;
}

export function DraftQuestions({ questions, answers, targetId, onAnswer }: DraftQuestionsProps) {
  return (
    <div className='flex flex-col gap-6'>
      {questions.map((question) => (
        <QuestionField
          key={question.id}
          question={question}
          value={answers[question.id] ?? ''}
          isTarget={question.id === targetId}
          onChange={(value) => onAnswer(question.id, value)}
        />
      ))}
    </div>
  );
}
