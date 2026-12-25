'use client';

import { useState } from 'react';

import { Icons } from '@/components/icons';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { useDebouncedCallback } from '@/hooks/use-debounced-callback';
import { cn } from '@/lib/utils';

interface AdminSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  type?: 'search' | 'number';
  className?: string;
}

function isPositiveInt(text: string): boolean {
  const parsed = Number(text);
  return Number.isInteger(parsed) && parsed > 0;
}

export function AdminSearchInput({
  value,
  onChange,
  label,
  placeholder,
  type = 'search',
  className = 'w-56'
}: AdminSearchInputProps) {
  const [draft, setDraft] = useState(value);
  const [syncedValue, setSyncedValue] = useState(value);
  if (value !== syncedValue) {
    setSyncedValue(value);
    if (value !== draft.trim()) setDraft(value);
  }
  const invalid = type === 'number' && draft.trim() !== '' && !isPositiveInt(draft.trim());
  const commit = useDebouncedCallback((next: string) => {
    const trimmed = next.trim();
    if (type === 'number' && trimmed !== '' && !isPositiveInt(trimmed)) return;
    onChange(trimmed);
  }, 300);

  return (
    <InputGroup className={cn('h-8', className)}>
      <InputGroupAddon>
        <Icons.search />
      </InputGroupAddon>
      <InputGroupInput
        type={type}
        inputMode={type === 'number' ? 'numeric' : undefined}
        min={type === 'number' ? 1 : undefined}
        aria-label={label}
        aria-invalid={invalid || undefined}
        placeholder={placeholder ?? label}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          commit(event.target.value);
        }}
      />
    </InputGroup>
  );
}
