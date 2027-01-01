'use client';

import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ReviewedCard, ReviewMark } from '@/features/cv-review/components/reviewed-part';
import { ExpandableText } from './section-card';

export function AboutCard({ summary, onEdit }: { summary: string | null; onEdit: () => void }) {
  return (
    <ReviewedCard section='summary' role='region' aria-label='About'>
      <CardHeader className='flex flex-row items-center justify-between gap-4'>
        <div className='flex flex-wrap items-center gap-2'>
          <CardTitle className='text-lg'>About</CardTitle>
          <ReviewMark section='summary' name='About' />
        </div>
        {summary && (
          <Button variant='ghost' size='icon' aria-label='Edit about' onClick={onEdit}>
            <Icons.edit />
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {summary ? (
          <ExpandableText text={summary} clamp='long' />
        ) : (
          <div className='flex flex-wrap items-center justify-between gap-3'>
            <p className='text-muted-foreground text-sm'>
              Sum up your experience and what you do best.
            </p>
            <Button variant='outline' size='sm' onClick={onEdit}>
              <Icons.add />
              Add summary
            </Button>
          </div>
        )}
      </CardContent>
    </ReviewedCard>
  );
}
