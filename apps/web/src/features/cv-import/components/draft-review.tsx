'use client';

import { useId } from 'react';

import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  answersFor,
  DRAFT_SECTIONS,
  hasUnanswered,
  type CvDraft,
  type DraftAnswers,
  type DraftItem
} from '../lib/cv-draft';

interface ReviewItemProps {
  item: DraftItem;
  answers: string[];
  isIncomplete: boolean;
  isSelected: boolean;
  onSelect: (selected: boolean) => void;
}

function ReviewItem({ item, answers, isIncomplete, isSelected, onSelect }: ReviewItemProps) {
  const id = useId();
  const detail = [item.detail, ...answers].filter(Boolean).join(' · ');

  return (
    <li className='flex items-start gap-3 p-3'>
      <Checkbox
        id={id}
        className='mt-0.5'
        checked={isSelected}
        aria-describedby={`${id}-detail`}
        onCheckedChange={onSelect}
      />
      <div className='flex min-w-0 flex-1 flex-col gap-1'>
        <div className='flex flex-wrap items-center gap-2'>
          <label htmlFor={id} className='cursor-pointer font-medium break-words'>
            {item.title}
          </label>
          {isIncomplete && <Badge variant='outline'>Needs a detail</Badge>}
        </div>
        <div id={`${id}-detail`} className='text-muted-foreground flex flex-col gap-1 break-words'>
          {detail && <p>{detail}</p>}
          {item.replaces && (
            <p className='line-clamp-3'>
              <span className='text-foreground font-medium'>Replaces:</span> {item.replaces}
            </p>
          )}
        </div>
      </div>
    </li>
  );
}

interface DraftReviewProps {
  draft: CvDraft;
  answers: DraftAnswers;
  selected: ReadonlySet<string>;
  onSelect: (itemId: string, selected: boolean) => void;
}

export function DraftReview({ draft, answers, selected, onSelect }: DraftReviewProps) {
  const id = useId();
  return (
    <div className='flex flex-col gap-5'>
      {DRAFT_SECTIONS.map(({ section, label }) => {
        const items = draft.items.filter((item) => item.section === section);
        if (items.length === 0) return null;
        return (
          <section key={section} aria-labelledby={`${id}-${section}`}>
            <h3 id={`${id}-${section}`} className='mb-2 font-medium'>
              {label}
            </h3>
            <ul className='divide-y rounded-lg border'>
              {items.map((item) => (
                <ReviewItem
                  key={item.id}
                  item={item}
                  answers={answersFor(draft, answers, item.id)}
                  isIncomplete={hasUnanswered(draft, answers, item.id)}
                  isSelected={selected.has(item.id)}
                  onSelect={(isSelected) => onSelect(item.id, isSelected)}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
