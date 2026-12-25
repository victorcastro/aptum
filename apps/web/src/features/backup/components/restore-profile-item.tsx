'use client';

import { useId } from 'react';

import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import type { BackupProfilePreview, ProfileSummary } from '@/lib/api/generated/models';
import { retarget, type Choice, type Target } from '../lib/restore-plan';

const PROFILE_NAME_MAX_LENGTH = 60;

function summary(preview: BackupProfilePreview): string {
  const counts: Array<[number, string, string]> = [
    [preview.experiences, 'experience', 'experiences'],
    [preview.educations, 'study', 'studies'],
    [preview.skills, 'skill', 'skills'],
    [preview.languages, 'language', 'languages'],
    [preview.certifications, 'certification', 'certifications'],
    [preview.projects, 'project', 'projects']
  ];
  const parts = counts
    .filter(([count]) => count > 0)
    .map(([count, one, many]) => `${count} ${count === 1 ? one : many}`);
  return parts.length > 0 ? parts.join(', ') : 'Empty CV';
}

function toTarget(value: string): Target {
  return value === 'add' || value === 'skip' ? value : Number(value);
}

interface RestoreProfileItemProps {
  preview: BackupProfilePreview;
  profiles: ProfileSummary[];
  choice: Choice;
  error?: string;
  canAdd: boolean;
  onChange: (choice: Choice) => void;
}

export function RestoreProfileItem({
  preview,
  profiles,
  choice,
  error,
  canAdd,
  onChange
}: RestoreProfileItemProps) {
  const id = useId();
  const isRestored = choice.target !== 'skip';

  return (
    <li aria-label={preview.name} className='flex flex-col gap-3 rounded-lg border p-3'>
      <div className='min-w-0'>
        <p className='truncate font-medium'>{preview.name}</p>
        <p className='text-muted-foreground'>{summary(preview)}</p>
      </div>
      <Field>
        <FieldLabel htmlFor={`${id}-action`}>What to do</FieldLabel>
        <NativeSelect
          id={`${id}-action`}
          className='w-full'
          value={String(choice.target)}
          onChange={(event) => onChange(retarget(preview, toTarget(event.target.value)))}
        >
          {canAdd && <NativeSelectOption value='add'>Add as a new profile</NativeSelectOption>}
          {profiles.map((profile) => (
            <NativeSelectOption key={profile.id} value={String(profile.id)}>
              Replace {profile.name}
            </NativeSelectOption>
          ))}
          <NativeSelectOption value='skip'>Do not restore</NativeSelectOption>
        </NativeSelect>
        {preview.same_name_profile_id !== null && (
          <FieldDescription>You already have a profile with this name.</FieldDescription>
        )}
      </Field>
      {isRestored && (
        <Field data-invalid={error !== undefined || undefined}>
          <FieldLabel htmlFor={`${id}-name`}>Profile name</FieldLabel>
          <Input
            id={`${id}-name`}
            value={choice.name}
            maxLength={PROFILE_NAME_MAX_LENGTH}
            autoComplete='off'
            aria-invalid={error !== undefined || undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(event) => onChange({ ...choice, name: event.target.value })}
          />
          {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
        </Field>
      )}
      {isRestored && preview.skill_matches.length > 0 && (
        <p className='text-muted-foreground'>
          Skills that change their name here:{' '}
          {preview.skill_matches.map(({ name, becomes }) => `${name} → ${becomes}`).join(', ')}.
        </p>
      )}
    </li>
  );
}
