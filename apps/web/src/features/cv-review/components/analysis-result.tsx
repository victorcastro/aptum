'use client';

import { useId, type Ref } from 'react';

import { Icons, type Icon } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { RequirementStatus } from '@/lib/api/generated/models';
import { cn } from '@/lib/utils';
import type { StoredAnalysis } from '../hooks/use-stored-analysis';
import { ANALYSIS_SECTION_LABELS, FIT_LABELS, REQUIREMENT_LABELS } from '../lib/review';

const REQUIREMENT_STYLE: Record<RequirementStatus, { icon: Icon; text: string }> = {
  shown: { icon: Icons.circleCheck, text: 'text-emerald-700 dark:text-emerald-400' },
  partial: { icon: Icons.circle, text: 'text-amber-700 dark:text-amber-400' },
  missing: { icon: Icons.circleX, text: 'text-muted-foreground' }
};

const listFormat = new Intl.ListFormat('en');

interface AnalysisResultProps {
  analysis: StoredAnalysis;
  isOutdated: boolean;
  headingRef: Ref<HTMLHeadingElement>;
  onRepeat: () => void;
}

export function AnalysisResult({
  analysis: { result, targetRole, language },
  isOutdated,
  headingRef,
  onRepeat
}: AnalysisResultProps) {
  const id = useId();
  const { fit, summary, strengths, requirements, notices, failed_sections: failed } = result;
  return (
    <section
      aria-labelledby={`${id}-title`}
      className='flex flex-col gap-4 rounded-lg border border-violet-500/20 bg-linear-to-br from-violet-500/10 via-fuchsia-500/5 to-transparent p-4 text-sm wrap-anywhere'
    >
      <div className='flex flex-wrap items-center gap-2'>
        <h3
          ref={headingRef}
          id={`${id}-title`}
          tabIndex={-1}
          className='focus-visible:ring-ring/50 rounded-sm font-medium outline-none focus-visible:ring-3'
        >
          Review with AI
        </h3>
        <Badge variant='ai'>
          <Icons.sparkles aria-hidden />
          AI opinion
        </Badge>
      </div>
      {isOutdated && (
        <div className='bg-background flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3'>
          <p role='status'>Your CV changed since this review.</p>
          <Button type='button' variant='ai' size='sm' onClick={onRepeat}>
            <Icons.refresh aria-hidden />
            Review again
          </Button>
        </div>
      )}
      <div className='flex flex-col gap-1'>
        <p>
          Fit with <span className='font-medium'>{targetRole}</span>, according to AI:{' '}
          <span className='font-semibold'>{fit ? FIT_LABELS[fit] : 'Not decided'}</span>
        </p>
        <p className='text-muted-foreground'>
          {fit
            ? 'It compares what the AI found in your CV with what this job usually asks for. It does not change your score.'
            : 'There was not enough information this time. It does not change your score.'}
        </p>
      </div>
      {failed.length > 0 && (
        <p className='flex gap-2'>
          <Icons.warning
            aria-hidden
            className='mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400'
          />
          The AI could not review{' '}
          {listFormat.format(failed.map((section) => ANALYSIS_SECTION_LABELS[section]))}. The rest
          is here.
        </p>
      )}
      {summary && <p lang={language}>{summary}</p>}
      <div className='grid gap-4 md:grid-cols-2 min-[90rem]:grid-cols-1'>
        {strengths.length > 0 && (
          <section aria-labelledby={`${id}-strengths`} className='flex min-w-0 flex-col gap-2'>
            <h4 id={`${id}-strengths`} className='font-medium'>
              What works well
            </h4>
            <ul className='flex flex-col gap-3'>
              {strengths.map(({ text, quote }) => (
                <li key={quote} className='flex flex-col gap-1'>
                  <p lang={language}>{text}</p>
                  <blockquote className='text-muted-foreground border-l-2 pl-3'>{quote}</blockquote>
                </li>
              ))}
            </ul>
          </section>
        )}
        {requirements.length > 0 && (
          <section aria-labelledby={`${id}-requirements`} className='flex min-w-0 flex-col gap-2'>
            <h4 id={`${id}-requirements`} className='font-medium'>
              What this job usually asks for
            </h4>
            <ul className='flex flex-col gap-2'>
              {requirements.map(({ text, status }) => {
                const { icon: StatusIcon, text: color } = REQUIREMENT_STYLE[status];
                return (
                  <li key={text} className='flex items-start gap-2'>
                    <StatusIcon aria-hidden className={cn('mt-0.5 size-4 shrink-0', color)} />
                    <span lang={language} className='min-w-0 flex-1'>
                      {text}
                    </span>
                    <span className={cn('shrink-0 text-xs font-medium', color)}>
                      {REQUIREMENT_LABELS[status]}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
      {notices.length > 0 && (
        <section aria-labelledby={`${id}-notices`} className='flex flex-col gap-1'>
          <h4 id={`${id}-notices`} className='font-medium'>
            Good to know
          </h4>
          <ul className='list-disc pl-5'>
            {notices.map((notice) => (
              <li key={notice}>{notice}</li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
