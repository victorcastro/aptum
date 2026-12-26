'use client';

import { useId } from 'react';

import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import type { TextImprovementQuestion } from '@/lib/api/generated/models';
import {
  MAX_ANSWER_LENGTH,
  NO_ANSWER,
  type QuestionAnswer,
  type QuestionAnswers
} from '../lib/text-improvement';

interface QuestionFieldProps {
  question: TextImprovementQuestion;
  answer: QuestionAnswer;
  disabled: boolean;
  onAnswer: (answer: QuestionAnswer) => void;
}

function QuestionField({ question, answer, disabled, onAnswer }: QuestionFieldProps) {
  const id = useId();
  return (
    <Field>
      <FieldLabel id={`${id}-label`} htmlFor={id}>
        {question.text}
      </FieldLabel>
      {question.reason && (
        <FieldDescription id={`${id}-reason`}>{question.reason}</FieldDescription>
      )}
      <Input
        id={id}
        value={answer.text}
        maxLength={MAX_ANSWER_LENGTH}
        autoComplete='off'
        disabled={disabled || answer.isUnknown}
        aria-describedby={question.reason ? `${id}-reason` : undefined}
        onChange={(event) => onAnswer({ ...answer, text: event.target.value })}
      />
      <Field orientation='horizontal'>
        <Checkbox
          id={`${id}-unknown`}
          aria-describedby={`${id}-label`}
          checked={answer.isUnknown}
          disabled={disabled}
          onCheckedChange={(isUnknown) => onAnswer({ ...answer, isUnknown })}
        />
        <FieldLabel htmlFor={`${id}-unknown`} className='font-normal'>
          I don’t know
        </FieldLabel>
      </Field>
    </Field>
  );
}

interface QuestionsStepProps {
  questions: readonly TextImprovementQuestion[];
  answers: QuestionAnswers;
  disabled: boolean;
  onAnswer: (questionId: string, answer: QuestionAnswer) => void;
}

export function QuestionsStep({ questions, answers, disabled, onAnswer }: QuestionsStepProps) {
  return (
    <div className='flex flex-col gap-6'>
      {questions.map((question) => (
        <QuestionField
          key={question.id}
          question={question}
          answer={answers[question.id] ?? NO_ANSWER}
          disabled={disabled}
          onAnswer={(answer) => onAnswer(question.id, answer)}
        />
      ))}
    </div>
  );
}
