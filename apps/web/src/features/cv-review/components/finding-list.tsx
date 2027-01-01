'use client';

import { useId, useState } from 'react';

import { Icons, type Icon } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type {
  CVRead,
  FindingSeverity,
  ReviewFinding,
  TextLanguage
} from '@/lib/api/generated/models';
import { cn } from '@/lib/utils';
import { findingPlace, type OrderedFindings } from '../lib/review';

export interface FindingAction {
  label: string;
  open: () => void;
}

export type FindingActionFor = (finding: ReviewFinding) => FindingAction | null;

const SEVERITY_STYLE: Record<FindingSeverity, { label: string; icon: Icon; text: string }> = {
  error: { label: 'Fix this first', icon: Icons.alertCircle, text: 'text-destructive' },
  warning: {
    label: 'Important',
    icon: Icons.warning,
    text: 'text-amber-700 dark:text-amber-400'
  },
  suggestion: { label: 'Suggestion', icon: Icons.info, text: 'text-muted-foreground' }
};

interface FindingRowProps {
  cv: CVRead;
  finding: ReviewFinding;
  showsSource: boolean;
  aiLanguage?: TextLanguage;
  actionFor: FindingActionFor;
}

export function FindingRow({ cv, finding, showsSource, aiLanguage, actionFor }: FindingRowProps) {
  const id = useId();
  const { label, icon: SeverityIcon, text } = SEVERITY_STYLE[finding.severity];
  const isFromAi = finding.source === 'ai';
  const lang = isFromAi ? aiLanguage : undefined;
  const action = actionFor(finding);
  return (
    <li className='flex items-start gap-3 py-3 first:pt-0 last:pb-0'>
      <SeverityIcon aria-hidden className={cn('mt-0.5 size-4 shrink-0', text)} />
      <div className='flex min-w-0 flex-1 flex-col gap-1 text-sm wrap-anywhere'>
        <p className='flex flex-wrap items-center gap-x-2 gap-y-1 text-xs'>
          <span className={cn('font-medium', text)}>{label}</span>
          {showsSource && <Badge variant='outline'>{isFromAi ? 'AI' : 'Aptum rules'}</Badge>}
          <span id={`${id}-place`} className='text-muted-foreground'>
            {findingPlace(cv, finding)}
          </span>
        </p>
        <h4 id={`${id}-title`} lang={lang} className='font-medium'>
          {finding.title}
        </h4>
        <p lang={lang}>{finding.detail}</p>
        {finding.quote && (
          <blockquote className='text-muted-foreground border-l-2 pl-3'>{finding.quote}</blockquote>
        )}
        {!action && <p className='text-muted-foreground'>This is no longer on your CV.</p>}
      </div>
      {action && (
        <Button
          id={`${id}-action`}
          type='button'
          variant='outline'
          size='sm'
          aria-labelledby={`${id}-action ${id}-title ${id}-place`}
          onClick={action.open}
        >
          {action.label}
        </Button>
      )}
    </li>
  );
}

interface FindingListProps {
  cv: CVRead;
  findings: OrderedFindings;
  isPrioritized: boolean;
  aiLanguage?: TextLanguage;
  actionFor: FindingActionFor;
}

export function FindingList({
  cv,
  findings: { first, others },
  isPrioritized,
  aiLanguage,
  actionFor
}: FindingListProps) {
  const id = useId();
  const [showsAll, setShowsAll] = useState(false);
  const row = (finding: ReviewFinding) => (
    <FindingRow
      key={finding.id}
      cv={cv}
      finding={finding}
      showsSource={isPrioritized}
      aiLanguage={aiLanguage}
      actionFor={actionFor}
    />
  );
  return (
    <section aria-labelledby={`${id}-title`} className='flex min-w-0 flex-col gap-3'>
      <h3 id={`${id}-title`} className='font-medium'>
        {isPrioritized ? 'What to do first' : 'What you can improve'}
      </h3>
      {first.length === 0 && (
        <p className='text-muted-foreground text-sm'>
          {others.length === 0
            ? 'Nothing to improve here. Well done.'
            : 'You have finished the most important points.'}
        </p>
      )}
      {first.length > 0 && <ul className='divide-y'>{first.map(row)}</ul>}
      {others.length > 0 && (
        <>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            className='self-start'
            aria-expanded={showsAll}
            aria-controls={`${id}-others`}
            onClick={() => setShowsAll((shown) => !shown)}
          >
            <Icons.chevronDown
              aria-hidden
              className={cn('transition-transform', showsAll && 'rotate-180')}
            />
            {showsAll ? 'Show fewer' : `Show ${others.length} more`}
          </Button>
          <ul id={`${id}-others`} hidden={!showsAll} className='divide-y'>
            {others.map(row)}
          </ul>
        </>
      )}
    </section>
  );
}
