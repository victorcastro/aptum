'use client';

import { useId, useState } from 'react';

import type { Icon } from '@/components/icons';
import { Icons } from '@/components/icons';
import { RichText } from '@/components/rich-text';
import { Button } from '@/components/ui/button';
import { CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ReviewedCard, ReviewMark } from '@/features/cv-review/components/reviewed-part';
import type { ReviewSection } from '@/lib/api/generated/models';
import { toPlain } from '@/lib/richtext';
import { cn } from '@/lib/utils';
import { sectionId } from '../lib/section-id';

interface SectionCardProps {
  section: ReviewSection;
  title: string;
  icon: Icon;
  isEmpty: boolean;
  emptyText: string;
  onAdd?: () => void;
  addLabel?: string;
  onEdit?: () => void;
  children: React.ReactNode;
}

export function SectionCard({
  section,
  title,
  icon: SectionIcon,
  isEmpty,
  emptyText,
  onAdd,
  addLabel = `Add ${title.toLowerCase()}`,
  onEdit,
  children
}: SectionCardProps) {
  const headingId = useId();
  return (
    <ReviewedCard
      section={section}
      id={sectionId(section)}
      tabIndex={-1}
      aria-labelledby={headingId}
      role='region'
      className='focus-visible:ring-ring/50 scroll-mt-20 outline-none focus-visible:ring-3'
    >
      <CardHeader className='flex flex-row flex-wrap items-center justify-between gap-x-4 gap-y-2'>
        <div className='flex flex-wrap items-center gap-2'>
          <CardTitle id={headingId} className='flex items-center gap-2 text-lg'>
            <SectionIcon className='text-muted-foreground size-5' />
            {title}
          </CardTitle>
          <ReviewMark section={section} name={title} />
        </div>
        <div className='flex items-center gap-1'>
          {onAdd && !isEmpty && (
            <Button variant='outline' size='sm' onClick={onAdd}>
              <Icons.add />
              {addLabel}
            </Button>
          )}
          {onEdit && !isEmpty && (
            <Button
              variant='ghost'
              size='icon'
              aria-label={`Edit ${title.toLowerCase()}`}
              onClick={onEdit}
            >
              <Icons.edit />
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {isEmpty ? (
          <div className='flex flex-wrap items-center justify-between gap-3'>
            <p className='text-muted-foreground text-sm'>{emptyText}</p>
            {(onAdd ?? onEdit) && (
              <Button variant='outline' size='sm' onClick={onAdd ?? onEdit}>
                <Icons.add />
                {addLabel}
              </Button>
            )}
          </div>
        ) : (
          children
        )}
      </CardContent>
    </ReviewedCard>
  );
}

const CLAMPS = {
  short: { characters: 280, lines: 3, className: 'line-clamp-3' },
  long: { characters: 560, lines: 6, className: 'line-clamp-6' }
};

export function ExpandableText({
  text,
  className,
  clamp = 'short'
}: {
  text: string;
  className?: string;
  clamp?: keyof typeof CLAMPS;
}) {
  const limit = CLAMPS[clamp];
  const [expanded, setExpanded] = useState(false);
  const plain = toPlain(text);
  const isLong = plain.length > limit.characters || plain.split('\n').length > limit.lines;
  return (
    <div className={className}>
      <p className={cn('text-sm leading-relaxed', isLong && !expanded && limit.className)}>
        <RichText text={text} />
      </p>
      {isLong && (
        <Button
          variant='link'
          size='sm'
          aria-expanded={expanded}
          className='text-muted-foreground h-auto px-0'
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? 'Show less' : 'Show more'}
        </Button>
      )}
    </div>
  );
}

export function EntryList({ children }: { children: React.ReactNode }) {
  return (
    <ul className='divide-y [&>li]:py-4 [&>li:first-child]:pt-0 [&>li:last-child]:pb-0'>
      {children}
    </ul>
  );
}
