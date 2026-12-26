'use client';

import { useState } from 'react';

import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { MONTH_NAMES, formatMonth, parseMonth, toMonthValue } from '@/lib/month';
import { cn } from '@/lib/utils';

interface MonthPickerProps {
  id?: string;
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
  clearable?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
}

export function MonthPicker({
  id,
  value,
  onChange,
  placeholder = 'Pick a month',
  clearable = true,
  disabled = false,
  invalid = false,
  className,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy
}: MonthPickerProps) {
  const selected = parseMonth(value);
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(selected?.year ?? 0);

  const handleOpenChange = (next: boolean) => {
    if (next) setViewYear(selected?.year ?? new Date().getFullYear());
    setOpen(next);
  };

  const select = (next: string | null) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            type='button'
            variant='outline'
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-labelledby={labelledBy}
            aria-describedby={describedBy}
            className={cn(
              'w-full justify-start font-normal',
              !selected && 'text-muted-foreground',
              className
            )}
          />
        }
      >
        <Icons.calendar />
        {selected ? formatMonth(value) : placeholder}
      </PopoverTrigger>
      <PopoverContent align='start' className='w-64 p-3'>
        <div className='flex items-center justify-between'>
          <Button
            type='button'
            variant='ghost'
            size='icon-sm'
            aria-label='Previous year'
            onClick={() => setViewYear((year) => year - 1)}
          >
            <Icons.chevronLeft />
          </Button>
          <span className='text-sm font-medium tabular-nums' aria-live='polite'>
            {viewYear}
          </span>
          <Button
            type='button'
            variant='ghost'
            size='icon-sm'
            aria-label='Next year'
            onClick={() => setViewYear((year) => year + 1)}
          >
            <Icons.chevronRight />
          </Button>
        </div>
        <div className='mt-2 grid grid-cols-3 gap-1'>
          {MONTH_NAMES.map((name, index) => {
            const isSelected = selected?.year === viewYear && selected.month === index + 1;
            return (
              <Button
                key={name}
                type='button'
                size='sm'
                variant={isSelected ? 'default' : 'ghost'}
                aria-pressed={isSelected}
                aria-label={`${name} ${viewYear}`}
                onClick={() => select(toMonthValue(viewYear, index + 1))}
              >
                {name}
              </Button>
            );
          })}
        </div>
        {clearable && selected && (
          <Button
            type='button'
            variant='ghost'
            size='sm'
            className='mt-2 w-full'
            onClick={() => select(null)}
          >
            Clear
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
