'use client';

import { useId } from 'react';

import { Field, FieldDescription, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import type { DraftAnswers, DraftQuestion } from '../lib/cv-draft';

const ANSWER_MAX_LENGTH = 200;

interface QuestionFieldProps {
  question: DraftQuestion;
  value: string;
  onChange: (value: string) => void;
}

function QuestionField({ question, value, onChange }: QuestionFieldProps) {
  const id = useId();

  if (!question.options) {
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
          <Field key={option} orientation='horizontal'>
            <RadioGroupItem id={`${id}-${index}`} value={option} />
            <FieldLabel htmlFor={`${id}-${index}`} className='font-normal'>
              {option}
            </FieldLabel>
          </Field>
        ))}
      </RadioGroup>
    </FieldSet>
  );
}

interface DraftQuestionsProps {
  questions: DraftQuestion[];
  answers: DraftAnswers;
  onAnswer: (questionId: string, value: string) => void;
}

export function DraftQuestions({ questions, answers, onAnswer }: DraftQuestionsProps) {
  return (
    <div className='flex flex-col gap-6'>
      {questions.map((question) => (
        <QuestionField
          key={question.id}
          question={question}
          value={answers[question.id] ?? ''}
          onChange={(value) => onAnswer(question.id, value)}
        />
      ))}
    </div>
  );
}
