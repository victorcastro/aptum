'use client';

import Link from 'next/link';
import { useCallback, useId, useRef, useState } from 'react';

import { Icons } from '@/components/icons';
import { SectionLoadError } from '@/components/section/section-table';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { AI_KEY_PATH } from '@/features/ai-settings/lib/ai-key-link';
import { useGetCvReview } from '@/lib/api/generated/endpoints/cv-review/cv-review';
import type { ReviewRead, ScoreLevel } from '@/lib/api/generated/models';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import { contentKey, LEVEL_LABELS, orderedFindings } from '../lib/review';
import { AnalysisDialog } from './analysis-dialog';
import { AnalysisResult } from './analysis-result';
import { CategoryScores } from './category-scores';
import { useCvReview } from './cv-review-provider';
import { FindingList } from './finding-list';

const COLUMN_QUERY = '(min-width: 90rem)';

const ASK_FOR_AI = {
  missing: 'Add API key to review with AI',
  off: 'Turn on AI to review your CV'
};

const LEVEL_STYLE: Record<ScoreLevel, string> = {
  strong: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300',
  good: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300',
  fair: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  needs_work: 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
};

function Score({ review: { score, level, findings } }: { review: ReviewRead }) {
  if (score === null || level === null) {
    return (
      <p className='text-muted-foreground text-sm'>
        Your CV is still empty. Add a job, your studies or your skills to see your score.
      </p>
    );
  }
  const points = findings.length;
  return (
    <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
      <p aria-hidden className='flex items-baseline gap-1 tabular-nums'>
        <span className='text-3xl font-semibold'>{score}</span>
        <span className='text-muted-foreground text-sm'>/ 100</span>
      </p>
      <Badge aria-hidden className={LEVEL_STYLE[level]}>
        {LEVEL_LABELS[level]}
      </Badge>
      {points > 0 && (
        <p aria-hidden className='text-muted-foreground text-sm'>
          {points === 1 ? '1 point to improve' : `${points} points to improve`}
        </p>
      )}
      <p role='status' className='sr-only'>
        Your score is {score} out of 100: {LEVEL_LABELS[level]}. Points to improve: {points}.
      </p>
    </div>
  );
}

export function CvReviewCard() {
  const {
    cv,
    aiStatus,
    canUseAi,
    analysis,
    storeAnalysis,
    isReviewing,
    setIsReviewing,
    actionFor
  } = useCvReview();
  const id = useId();
  const review = useGetCvReview();
  const isMobile = useIsMobile();
  const isColumn = useMediaQuery(COLUMN_QUERY);
  const [isOpen, setIsOpen] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const isJustReviewed = useRef(false);
  const resultHeading = useRef<HTMLHeadingElement>(null);

  const shown = review.data ?? analysis?.result.review;
  const isEmpty = review.data?.score === null;
  const hasDetails = shown !== undefined && (!isEmpty || analysis !== undefined);

  const closedLabel = !isMobile
    ? 'Show details'
    : shown?.findings.length
      ? 'See what to improve'
      : 'See your score by part';

  const focusNewResult = useCallback((heading: HTMLHeadingElement | null) => {
    resultHeading.current = heading;
    if (isJustReviewed.current) heading?.focus();
  }, []);

  const stopAsking = () => {
    setIsReviewing(false);
    setIsAsking(false);
  };

  const ask = () => {
    isJustReviewed.current = false;
    setIsAsking(true);
  };

  return (
    <Card
      role='region'
      aria-labelledby={`${id}-title`}
      className='bg-linear-to-l min-[90rem]:max-h-[calc(100dvh-5.5rem)] min-[90rem]:overflow-y-auto min-[90rem]:bg-linear-to-b from-violet-500/15 via-purple-500/6 to-violet-500/3 ring-violet-500/25 [--muted-foreground:var(--color-neutral-600)] dark:from-violet-500/20 dark:via-purple-500/10 dark:to-violet-500/4 dark:ring-violet-400/25 dark:[--muted-foreground:var(--color-neutral-400)]'
    >
      <CardContent className='flex flex-col gap-4'>
        <div className='flex flex-wrap items-center justify-between gap-x-6 gap-y-3'>
          <div className='flex min-w-0 flex-col gap-1'>
            <h2 id={`${id}-title`} className='text-sm font-medium'>
              CV review
            </h2>
            {review.isPending && (
              <Skeleton className='h-9 w-52' role='status' aria-label='Loading your score' />
            )}
            {review.data && <Score review={review.data} />}
            {review.data && !isEmpty && (!isMobile || isOpen) && (
              <p className='text-muted-foreground max-w-prose text-sm'>
                A guide to how complete and detailed your CV is. It does not judge your writing or
                spelling, or predict what a company or a filter will decide.
              </p>
            )}
          </div>
          <div className='flex flex-wrap items-center gap-2 max-md:w-full max-md:justify-between'>
            {hasDetails && !isColumn && (
              <Button
                type='button'
                variant='ghost'
                size='sm'
                aria-expanded={isOpen}
                aria-controls={`${id}-details`}
                onClick={() => setIsOpen((open) => !open)}
              >
                <Icons.chevronDown
                  aria-hidden
                  className={cn('transition-transform', isOpen && 'rotate-180')}
                />
                {isOpen ? 'Hide details' : closedLabel}
              </Button>
            )}
            {!isEmpty && canUseAi && (
              <Button type='button' variant='ai' size='sm' onClick={ask}>
                <Icons.sparkles aria-hidden />
                Review with AI
              </Button>
            )}
            {!isEmpty && (aiStatus === 'missing' || aiStatus === 'off') && (
              <Link
                href={AI_KEY_PATH}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                {ASK_FOR_AI[aiStatus]}
              </Link>
            )}
          </div>
        </div>
        {review.isError && (
          <SectionLoadError error={review.error} onRetry={() => void review.refetch()} />
        )}
        {hasDetails && (
          <div
            id={`${id}-details`}
            hidden={!isOpen && !isColumn}
            className='flex flex-col gap-6 [&[hidden]]:hidden'
          >
            {analysis && (
              <AnalysisResult
                analysis={analysis}
                isOutdated={contentKey(analysis.cv) !== contentKey(cv)}
                headingRef={focusNewResult}
                onRepeat={ask}
              />
            )}
            <div className='grid items-start gap-6 lg:grid-cols-3 min-[90rem]:grid-cols-1'>
              {!isEmpty && <CategoryScores categories={shown.categories} />}
              <div className='min-w-0 lg:col-span-2 min-[90rem]:col-span-1'>
                <FindingList
                  cv={cv}
                  findings={orderedFindings(shown, analysis?.result)}
                  isPrioritized={analysis !== undefined}
                  aiLanguage={analysis?.language}
                  actionFor={actionFor}
                />
              </div>
            </div>
          </div>
        )}
        {isAsking && (
          <AnalysisDialog
            cv={cv}
            suggestedRole={review.data?.suggested_target_role ?? cv.headline}
            isWorking={isReviewing}
            onWorkingChange={setIsReviewing}
            finalFocus={() => !isJustReviewed.current || (resultHeading.current ?? false)}
            onDone={(done) => {
              isJustReviewed.current = true;
              storeAnalysis(done);
              setIsOpen(true);
              stopAsking();
            }}
            onClose={stopAsking}
          />
        )}
      </CardContent>
    </Card>
  );
}
