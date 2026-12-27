'use client';

import { useId, useState } from 'react';
import { useController, type Control, type FieldPath, type FieldValues } from 'react-hook-form';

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
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { useDegrees } from '../hooks/use-degrees';

interface DegreeFieldProps<TValues extends FieldValues> {
  control: Control<TValues>;
  name: FieldPath<TValues>;
  label: string;
  description?: string;
  required?: boolean;
}

export function DegreeField<TValues extends FieldValues>({
  control,
  name,
  label,
  description,
  required
}: DegreeFieldProps<TValues>) {
  const id = useId();
  const { field, fieldState } = useController({ control, name });
  const [open, setOpen] = useState(false);
  const { data: groups = [] } = useDegrees();
  const value = typeof field.value === 'number' ? field.value : null;
  const selected = groups.flatMap((group) => group.options).find((option) => option.id === value);

  return (
    <Field data-field={name} data-invalid={fieldState.invalid}>
      <FieldLabel htmlFor={id}>
        {label}
        {required && (
          <span aria-hidden className='text-destructive'>
            *
          </span>
        )}
      </FieldLabel>
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) field.onBlur();
        }}
      >
        <PopoverTrigger
          render={
            <Button
              id={id}
              type='button'
              variant='outline'
              aria-invalid={fieldState.invalid || undefined}
              aria-required={required}
              className={cn(
                'w-full justify-between font-normal',
                !selected && 'text-muted-foreground'
              )}
            />
          }
        >
          <span className='truncate'>{selected?.name ?? 'Select a degree'}</span>
          <Icons.chevronsUpDown className='opacity-50' />
        </PopoverTrigger>
        <PopoverContent align='start' className='w-(--anchor-width) min-w-64 p-0'>
          <Command>
            <CommandInput placeholder='Search degrees…' />
            <CommandList>
              <CommandEmpty>No degree matches. The list grows with each release.</CommandEmpty>
              {groups.map((group) => (
                <CommandGroup key={group.heading} heading={group.heading}>
                  {group.options.map((option) => (
                    <CommandItem
                      key={option.id}
                      value={option.name}
                      data-checked={option.id === value}
                      onSelect={() => {
                        field.onChange(option.id);
                        setOpen(false);
                      }}
                    >
                      {option.name}
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {description && <FieldDescription>{description}</FieldDescription>}
      <FieldError errors={[fieldState.error]} />
    </Field>
  );
}
