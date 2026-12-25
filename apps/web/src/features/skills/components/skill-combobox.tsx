'use client';

import { keepPreviousData } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';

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
import { useDebounce } from '@/hooks/use-debounce';
import { errorMessage } from '@/lib/api/errors';
import { useCreateSkill, useSearchSkills } from '@/lib/api/generated/endpoints/skills/skills';
import type { SkillRead } from '@/lib/api/generated/models';
import { cn } from '@/lib/utils';

interface SkillComboboxProps {
  id?: string;
  value: Pick<SkillRead, 'id' | 'name'> | null;
  onChange: (skill: SkillRead | null) => void;
  ownedSkillIds?: ReadonlySet<number>;
  placeholder?: string;
  invalid?: boolean;
  disabled?: boolean;
}

export function SkillCombobox({
  id,
  value,
  onChange,
  ownedSkillIds,
  placeholder = 'Search skills…',
  invalid = false,
  disabled = false
}: SkillComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const term = useDebounce(search.trim(), 250);
  const skills = useSearchSkills(term ? { q: term } : {}, {
    query: { enabled: open, placeholderData: keepPreviousData }
  });
  const results = skills.data ?? [];
  const typed = search.trim();
  const hasExactMatch = results.some((skill) => skill.name.toLowerCase() === typed.toLowerCase());

  const select = (skill: SkillRead) => {
    onChange(skill);
    setOpen(false);
    setSearch('');
  };

  const createSkill = useCreateSkill({
    mutation: {
      onSuccess: select,
      onError: (error) => toast.error(errorMessage(error, 'Could not create the skill'))
    }
  });

  return (
    <Popover open={open} onOpenChange={setOpen}>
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
        <span className='flex min-w-0 items-center gap-2'>
          <Icons.skills />
          <span className='truncate'>{value ? value.name : placeholder}</span>
        </span>
        <Icons.chevronsUpDown className='opacity-50' />
      </PopoverTrigger>
      <PopoverContent align='start' className='w-(--anchor-width) min-w-64 p-0'>
        <Command shouldFilter={false}>
          <CommandInput value={search} onValueChange={setSearch} placeholder='Type a skill name…' />
          <CommandList>
            {skills.isError && <CommandEmpty>Search failed. Try again.</CommandEmpty>}
            {!skills.isError && results.length === 0 && (
              <CommandEmpty>
                {skills.isFetching || term !== typed
                  ? 'Searching…'
                  : typed
                    ? 'No skills found.'
                    : 'No skills yet. Type a name to create one.'}
              </CommandEmpty>
            )}
            {results.length > 0 && (
              <CommandGroup heading='Skills'>
                {results.map((skill) => {
                  const owned = ownedSkillIds?.has(skill.id) ?? false;
                  return (
                    <CommandItem
                      key={skill.id}
                      value={String(skill.id)}
                      data-checked={value?.id === skill.id}
                      disabled={owned}
                      onSelect={() => select(skill)}
                    >
                      <span className='truncate'>{skill.name}</span>
                      {owned && (
                        <span className='text-muted-foreground ml-auto text-xs'>Already added</span>
                      )}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}
            {typed.length > 0 && !hasExactMatch && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem
                    value='__create__'
                    disabled={createSkill.isPending}
                    onSelect={() => createSkill.mutate({ data: { name: typed } })}
                  >
                    <Icons.add />
                    {createSkill.isPending ? 'Creating…' : `Create “${typed}”`}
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
