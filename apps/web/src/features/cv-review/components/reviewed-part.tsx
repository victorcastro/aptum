'use client';

import { useRef, useState } from 'react';

import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import type { ReviewFinding, ReviewSection } from '@/lib/api/generated/models';
import { cn } from '@/lib/utils';
import type { CvPart, PartStatus } from '../lib/part-review';
import { useCvReview, usePartReview } from './cv-review-provider';
import { FindingRow, type FindingAction } from './finding-list';

const CARD_STYLE: Record<PartStatus, string> = {
  idle: '',
  reviewing: 'ring-2 ring-violet-500/50 motion-safe:animate-pulse',
  flagged:
    'bg-linear-to-br from-violet-500/10 via-fuchsia-500/4 to-transparent ring-2 ring-violet-500/45 dark:ring-violet-400/45',
  changed: ''
};

const FLAGGED_ENTRY =
  "relative isolate before:absolute before:-inset-x-2 before:inset-y-2 before:-z-10 before:rounded-lg before:bg-linear-to-br before:from-violet-500/12 before:to-fuchsia-500/5 before:ring-1 before:ring-violet-500/40 before:content-[''] first:before:-top-2 last:before:-bottom-2 dark:before:ring-violet-400/40";

export function ReviewedCard({
  section,
  className,
  ...props
}: React.ComponentProps<typeof Card> & { section: ReviewSection }) {
  const { status } = usePartReview({ section });
  return <Card data-review={status} className={cn(CARD_STYLE[status], className)} {...props} />;
}

export function ReviewedEntry({
  section,
  entryId,
  className,
  ...props
}: React.ComponentProps<'li'> & Required<CvPart>) {
  const { status } = usePartReview({ section, entryId });
  return (
    <li
      data-review={status}
      className={cn(status === 'flagged' && FLAGGED_ENTRY, className)}
      {...props}
    />
  );
}

export function ReviewMark({ section, entryId, name }: CvPart & { name: string }) {
  const { status, findings } = usePartReview({ section, entryId });
  if (status === 'changed') return <Badge variant='outline'>Changed since the AI review</Badge>;
  return status === 'flagged' ? <FindingsPopover name={name} findings={findings} /> : null;
}

function FindingsPopover({ name, findings }: { name: string; findings: ReviewFinding[] }) {
  const { cv, analysis, actionFor } = useCvReview();
  const [isOpen, setIsOpen] = useState(false);
  const nextAction = useRef<() => void>(undefined);
  const label = findings.length === 1 ? '1 AI note' : `${findings.length} AI notes`;

  const closeAndOpen = (finding: ReviewFinding): FindingAction | null => {
    const action = actionFor(finding);
    return (
      action && {
        label: action.label,
        open: () => {
          nextAction.current = action.open;
          setIsOpen(false);
        }
      }
    );
  };

  return (
    <Popover
      open={isOpen}
      onOpenChange={setIsOpen}
      onOpenChangeComplete={(open) => {
        if (open) return;
        nextAction.current?.();
        nextAction.current = undefined;
      }}
    >
      <PopoverTrigger
        render={
          <Button type='button' variant='ai' size='xs' aria-label={`${label} about ${name}`} />
        }
      >
        <Icons.sparkles aria-hidden />
        {label}
      </PopoverTrigger>
      <PopoverContent
        align='start'
        className='max-h-(--available-height) w-96 max-w-[calc(100vw-2rem)] overflow-y-auto p-4'
      >
        <PopoverTitle>What the AI noticed</PopoverTitle>
        <ul className='divide-y'>
          {findings.map((finding) => (
            <FindingRow
              key={finding.id}
              cv={cv}
              finding={finding}
              showsSource={false}
              aiLanguage={analysis?.language}
              actionFor={closeAndOpen}
            />
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
