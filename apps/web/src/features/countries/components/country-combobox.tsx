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
  CommandList,
  CommandSeparator
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { useCountries } from '../hooks/use-countries';

interface CountryComboboxProps {
  id?: string;
  value: string | null;
  onChange: (code: string | null) => void;
  onBlur?: () => void;
  placeholder?: string;
  clearable?: boolean;
  emptyLabel?: string;
  invalid?: boolean;
  disabled?: boolean;
}

export function CountryCombobox({
  id,
  value,
  onChange,
  onBlur,
  placeholder = 'Select a country…',
  clearable = true,
  emptyLabel,
  invalid = false,
  disabled = false
}: CountryComboboxProps) {
  const [open, setOpen] = useState(false);
  const countries = useCountries();

  const selected = countries.data?.find((country) => country.code === value);
  const label = selected?.name ?? value ?? emptyLabel;

  const select = (code: string | null) => {
    onChange(code);
    setOpen(false);
  };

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
            className={cn('w-full justify-between font-normal', !value && 'text-muted-foreground')}
          />
        }
      >
        <span className='truncate'>{label || placeholder}</span>
        <Icons.chevronsUpDown className='opacity-50' />
      </PopoverTrigger>
      <PopoverContent align='start' className='w-(--anchor-width) min-w-64 p-0'>
        <Command>
          <CommandInput placeholder='Search countries…' />
          <CommandList>
            {countries.isPending && <CommandEmpty>Loading countries…</CommandEmpty>}
            {countries.isError && <CommandEmpty>Could not load the countries.</CommandEmpty>}
            {countries.data && (
              <>
                <CommandEmpty>No countries found.</CommandEmpty>
                <CommandGroup>
                  {emptyLabel && (
                    <CommandItem
                      value={`__empty__ ${emptyLabel}`}
                      data-checked={!value}
                      onSelect={() => select(null)}
                    >
                      {emptyLabel}
                    </CommandItem>
                  )}
                  {countries.data.map((country) => (
                    <CommandItem
                      key={country.code}
                      value={`${country.name} ${country.code}`}
                      data-checked={country.code === value}
                      onSelect={() => select(country.code)}
                    >
                      {country.name}
                      <span className='text-muted-foreground ml-auto text-xs'>{country.code}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}
            {clearable && !emptyLabel && value && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem value='__clear__' onSelect={() => select(null)}>
                    <Icons.close />
                    Clear selection
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
