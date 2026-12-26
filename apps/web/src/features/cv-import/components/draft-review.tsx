'use client';

import { useId } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import type { CVImportRead, ImportItem } from '@/lib/api/generated/models';
import { answerLabels, DRAFT_SECTIONS, unansweredFor, type DraftAnswers } from '../lib/cv-draft';

interface ReviewItemProps {
  item: ImportItem;
  answers: string[];
  isSelected: boolean;
  onSelect: (selected: boolean) => void;
  onAnswerMissing?: () => void;
}

function ReviewItem({ item, answers, isSelected, onSelect, onAnswerMissing }: ReviewItemProps) {
  const isIncomplete = onAnswerMissing !== undefined;
  const id = useId();
  const detail = [item.detail, ...answers].filter(Boolean).join(' · ');

  return (
    <li className='flex items-start gap-3 p-3'>
      <Checkbox
        id={id}
        className='mt-0.5'
        checked={isSelected && !isIncomplete}
        disabled={isIncomplete}
        aria-describedby={`${id}-detail`}
        onCheckedChange={onSelect}
      />
      <div className='flex min-w-0 flex-1 flex-col gap-1'>
        <div className='flex flex-wrap items-center gap-2'>
          <label htmlFor={id} className='cursor-pointer font-medium wrap-anywhere'>
            {item.title}
          </label>
          {isIncomplete && <Badge variant='outline'>Needs a detail</Badge>}
        </div>
        <div
          id={`${id}-detail`}
          className='text-muted-foreground flex flex-col gap-1 wrap-anywhere'
        >
          {detail && <p className='whitespace-pre-line'>{detail}</p>}
          {item.replaces && (
            <p className='line-clamp-3 whitespace-pre-line'>
              <span className='text-foreground font-medium'>Replaces:</span> {item.replaces}
            </p>
          )}
        </div>
        {isIncomplete && (
          <Button
            variant='link'
            size='sm'
            className='self-start px-0'
            aria-label={`Answer question about ${item.title}`}
            onClick={onAnswerMissing}
          >
            Answer question
          </Button>
        )}
      </div>
    </li>
  );
}

interface DraftReviewProps {
  draft: CVImportRead;
  answers: DraftAnswers;
  selected: ReadonlySet<string>;
  onSelect: (itemId: string, selected: boolean) => void;
  onAnswerMissing: (questionId: string) => void;
}

export function DraftReview({
  draft,
  answers,
  selected,
  onSelect,
  onAnswerMissing
}: DraftReviewProps) {
  const id = useId();
  return (
    <div className='flex flex-col gap-5'>
      {draft.notices.length > 0 && (
        <section aria-labelledby={`${id}-notices`} className='bg-muted/50 rounded-lg p-3'>
          <h3 id={`${id}-notices`} className='mb-1 font-medium'>
            Good to know
          </h3>
          <ul className='list-disc pl-5 break-words'>
            {draft.notices.map((notice) => (
              <li key={notice}>{notice}</li>
            ))}
          </ul>
        </section>
      )}
      {draft.items.length === 0 && <p>We found nothing to add. Try another file.</p>}
      {DRAFT_SECTIONS.map(({ section, label }) => {
        const items = draft.items.filter((item) => item.section === section);
        if (items.length === 0) return null;
        return (
          <section key={section} aria-labelledby={`${id}-${section}`}>
            <h3 id={`${id}-${section}`} className='mb-2 font-medium'>
              {label}
            </h3>
            <ul className='divide-y rounded-lg border'>
              {items.map((item) => {
                const missing = unansweredFor(draft, answers, item.id);
                return (
                  <ReviewItem
                    key={item.id}
                    item={item}
                    answers={answerLabels(draft, answers, item.id)}
                    isSelected={selected.has(item.id)}
                    onSelect={(isSelected) => onSelect(item.id, isSelected)}
                    onAnswerMissing={missing && (() => onAnswerMissing(missing.id))}
                  />
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
