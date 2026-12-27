'use client';

import { useId, useState } from 'react';

import type { Icon } from '@/components/icons';
import { Icons } from '@/components/icons';
import { RichText } from '@/components/rich-text';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { toPlain } from '@/lib/richtext';
import { cn } from '@/lib/utils';

interface SectionCardProps {
  title: string;
  icon: Icon;
  isEmpty: boolean;
  emptyText: string;
  id: string;
  onAdd?: () => void;
  onEdit?: () => void;
  children: React.ReactNode;
}

export function SectionCard({
  title,
  icon: SectionIcon,
  isEmpty,
  emptyText,
  id,
  onAdd,
  onEdit,
  children
}: SectionCardProps) {
  const headingId = useId();
  return (
    <Card
      id={id}
      tabIndex={-1}
      aria-labelledby={headingId}
      role='region'
      className='focus-visible:ring-ring/50 scroll-mt-20 outline-none focus-visible:ring-3'
    >
      <CardHeader className='flex flex-row items-center justify-between gap-4'>
        <CardTitle id={headingId} className='flex items-center gap-2 text-lg'>
          <SectionIcon className='text-muted-foreground size-5' />
          {title}
        </CardTitle>
        <div className='flex items-center gap-1'>
          {onAdd && !isEmpty && (
            <Button
              variant='ghost'
              size='icon'
              aria-label={`Add ${title.toLowerCase()} entry`}
              onClick={onAdd}
            >
              <Icons.add />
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
                Add {title.toLowerCase()}
              </Button>
            )}
          </div>
        ) : (
          children
        )}
      </CardContent>
    </Card>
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
