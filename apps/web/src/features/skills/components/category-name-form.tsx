'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Field, FieldError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { LoadingButton } from '@/components/ui/loading-button';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import {
  skillCategorySchema,
  type SkillCategoryInput,
  type SkillCategoryValues
} from '../schemas/skill-category';

interface CategoryNameFormProps {
  initialName?: string;
  label: string;
  submitLabel: string;
  onSubmit: (name: string) => Promise<unknown>;
  onCancel?: () => void;
}

export function CategoryNameForm({
  initialName = '',
  label,
  submitLabel,
  onSubmit,
  onCancel
}: CategoryNameFormProps) {
  const form = useForm<SkillCategoryInput, unknown, SkillCategoryValues>({
    resolver: zodResolver(skillCategorySchema),
    defaultValues: { name: initialName }
  });
  useUnsavedChanges(form.formState.isDirty);
  const error = form.formState.errors.name;

  const submit = form.handleSubmit(async ({ name }) => {
    try {
      await onSubmit(name);
      form.reset({ name: '' });
    } catch {
      form.setFocus('name');
    }
  });

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.stopPropagation();
        void submit(event);
      }}
      className='flex flex-wrap items-start gap-2'
    >
      <Field data-invalid={error !== undefined} className='min-w-0 flex-1'>
        <Input
          aria-label={label}
          aria-invalid={error !== undefined}
          placeholder={onCancel ? undefined : 'New category, e.g. Data'}
          autoFocus={onCancel !== undefined}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && onCancel) {
              event.preventDefault();
              event.stopPropagation();
              onCancel();
            }
          }}
          {...form.register('name')}
        />
        <FieldError errors={[error]} />
      </Field>
      <LoadingButton type='submit' size='sm' loading={form.formState.isSubmitting}>
        {submitLabel}
      </LoadingButton>
      {onCancel && (
        <Button type='button' size='sm' variant='outline' onClick={onCancel}>
          Cancel
        </Button>
      )}
    </form>
  );
}
