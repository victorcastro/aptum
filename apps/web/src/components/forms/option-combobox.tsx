'use client';

import { useState } from 'react';

import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

interface OptionComboboxProps<TValue extends string | number> {
  id?: string;
  value: TValue | null;
  options: ReadonlyArray<{ value: TValue; label: string; keywords?: string }>;
  onChange: (value: TValue | null) => void;
  onBlur?: () => void;
  placeholder?: string;
  searchPlaceholder?: string;
  nullLabel?: string;
  invalid?: boolean;
  disabled?: boolean;
}

export function OptionCombobox<TValue extends string | number>({
  id,
  value,
  options,
  onChange,
  onBlur,
  placeholder = 'Select…',
  searchPlaceholder = 'Search…',
  nullLabel,
  invalid = false,
  disabled = false
}: OptionComboboxProps<TValue>) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) onBlur?.();
      }}
    >
      <PopoverTrigger
        render={
          <Button
            id={id}
            type='button'
            variant='outline'
            aria-invalid={invalid || undefined}
            disabled={disabled}
            className={cn(
              'w-full justify-between font-normal',
              !selected && 'text-muted-foreground'
            )}
          />
        }
      >
        <span className='truncate'>{selected?.label ?? nullLabel ?? placeholder}</span>
        <Icons.chevronsUpDown className='opacity-50' />
      </PopoverTrigger>
      <PopoverContent align='start' className='w-(--anchor-width) min-w-64 p-0'>
        <Command>
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList>
            <CommandEmpty>No results found.</CommandEmpty>
            <CommandGroup>
              {nullLabel && (
                <CommandItem
                  value={`__null__ ${nullLabel}`}
                  data-checked={value === null}
                  onSelect={() => {
                    onChange(null);
                    setOpen(false);
                  }}
                >
                  {nullLabel}
                </CommandItem>
              )}
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  value={option.keywords ? `${option.label} ${option.keywords}` : option.label}
                  data-checked={option.value === value}
                  onSelect={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                >
                  {option.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
