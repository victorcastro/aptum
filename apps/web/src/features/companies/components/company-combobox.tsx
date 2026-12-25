'use client';

import { keepPreviousData } from '@tanstack/react-query';
import { useState } from 'react';

import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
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
import { useCountryName } from '@/features/countries/hooks/use-countries';
import { locationLabel } from '@/features/profile/lib/profile';
import { useDebounce } from '@/hooks/use-debounce';
import { useSearchCompanies } from '@/lib/api/generated/endpoints/companies/companies';
import { cn } from '@/lib/utils';
import { canEditCompany, type CompanyOption } from '../lib/company';
import { CompanyCreateDialog } from './company-create-dialog';
import { CompanyEditDialog } from './company-edit-dialog';

interface CompanyComboboxProps {
  id?: string;
  value: CompanyOption | null;
  onChange: (company: CompanyOption | null) => void;
  placeholder?: string;
  clearable?: boolean;
  invalid?: boolean;
  disabled?: boolean;
  creatable?: boolean;
  editable?: boolean;
  excludeIds?: readonly number[];
}

export function CompanyCombobox({
  id,
  value,
  onChange,
  placeholder = 'Search companies…',
  clearable = false,
  invalid = false,
  disabled = false,
  creatable = true,
  editable: allowEdit = true,
  excludeIds = []
}: CompanyComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [creatingName, setCreatingName] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const editable = allowEdit && !disabled && canEditCompany(value);
  const countryName = useCountryName();

  const term = useDebounce(search.trim(), 250);
  const companies = useSearchCompanies(term ? { q: term } : {}, {
    query: { enabled: open, placeholderData: keepPreviousData }
  });
  const results = (companies.data ?? []).filter((company) => !excludeIds.includes(company.id));
  const typed = search.trim();
  const hasExactMatch = results.some(
    (company) => company.name.toLowerCase() === typed.toLowerCase()
  );

  const select = (company: CompanyOption | null) => {
    onChange(company);
    setOpen(false);
    setSearch('');
  };

  return (
    <div className='flex w-full items-center gap-2'>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              id={id}
              type='button'
              variant='outline'
              aria-invalid={invalid || undefined}
              disabled={disabled}
              className={cn(
                'min-w-0 flex-1 justify-between font-normal',
                !value && 'text-muted-foreground'
              )}
            />
          }
        >
          <span className='flex min-w-0 items-center gap-2'>
            <Icons.company />
            <span className='truncate'>{value ? value.name : placeholder}</span>
          </span>
          <Icons.chevronsUpDown className='opacity-50' />
        </PopoverTrigger>
        <PopoverContent align='start' className='w-(--anchor-width) min-w-64 p-0'>
          <Command shouldFilter={false}>
            <CommandInput
              value={search}
              onValueChange={setSearch}
              placeholder='Type a company name…'
            />
            <CommandList>
              {companies.isError && <CommandEmpty>Search failed. Try again.</CommandEmpty>}
              {!companies.isError && results.length === 0 && (
                <CommandEmpty>
                  {companies.isFetching || term !== typed
                    ? 'Searching…'
                    : typed
                      ? 'No companies found.'
                      : 'No companies yet. Type a name to create one.'}
                </CommandEmpty>
              )}
              {results.length > 0 && (
                <CommandGroup heading='Companies'>
                  {results.map((company) => (
                    <CommandItem
                      key={company.id}
                      value={String(company.id)}
                      data-checked={value?.id === company.id}
                      onSelect={() => select(company)}
                    >
                      <div className='flex min-w-0 flex-col'>
                        <span className='flex items-center gap-2'>
                          <span className='truncate'>{company.name}</span>
                          {company.is_consultancy && <Badge variant='secondary'>Consultancy</Badge>}
                        </span>
                        <span className='text-muted-foreground truncate text-xs'>
                          {locationLabel(
                            [
                              company.industry?.name,
                              company.city,
                              countryName(company.country_code)
                            ],
                            'No details'
                          )}
                        </span>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
              {creatable && typed.length > 0 && !hasExactMatch && (
                <>
                  <CommandSeparator />
                  <CommandGroup>
                    <CommandItem
                      value='__create__'
                      onSelect={() => {
                        setCreatingName(typed);
                        setOpen(false);
                      }}
                    >
                      <Icons.add />
                      Create “{typed}”
                    </CommandItem>
                  </CommandGroup>
                </>
              )}
              {clearable && value && (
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
      {editable && (
        <Button
          type='button'
          variant='outline'
          size='icon'
          aria-label={`Edit ${value?.name}`}
          onClick={() => setEditing(true)}
        >
          <Icons.edit />
        </Button>
      )}
      {creatingName !== null && (
        <CompanyCreateDialog
          initialName={creatingName}
          onClose={() => setCreatingName(null)}
          onCreated={(company) => {
            setCreatingName(null);
            select(company);
          }}
        />
      )}
      {editing && value && (
        <CompanyEditDialog
          company={value}
          onClose={() => setEditing(false)}
          onSaved={(company) => {
            setEditing(false);
            onChange(company);
          }}
        />
      )}
    </div>
  );
}
