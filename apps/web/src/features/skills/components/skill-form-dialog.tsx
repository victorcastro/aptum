'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { SelectField } from '@/components/forms/form-fields';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { LoadingButton } from '@/components/ui/loading-button';
import { useSectionSave } from '@/features/cvs/hooks/use-current-cv';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { addSkill, updateSkill, useListSkillsGrouped } from '@/lib/api/generated/endpoints/cvs/cvs';
import type { CVSkillItem, SkillCategoryRef, SkillRead } from '@/lib/api/generated/models';
import { changedFields } from '@/lib/schemas';
import { OTHER_LABEL, useSkillCategories } from '../hooks/use-skill-categories';
import { ownedSkillIds } from '../lib/skill-groups';
import { skillFormSchema, type SkillFormInput, type SkillFormValues } from '../schemas/skill';
import { SkillCombobox } from './skill-combobox';

interface SkillFormDialogProps {
  cvSkill?: CVSkillItem;
  category?: SkillCategoryRef | null;
  defaultCategoryId?: number | null;
  onOpenChange: (open: boolean) => void;
}

export function SkillFormDialog({
  cvSkill,
  category,
  defaultCategoryId = null,
  onOpenChange
}: SkillFormDialogProps) {
  const skillId = useId();
  const save = useSectionSave('Skill', () => onOpenChange(false), false);
  const [skill, setSkill] = useState<Pick<SkillRead, 'id' | 'name'> | null>(
    cvSkill ? { id: cvSkill.skill_id, name: cvSkill.name } : null
  );
  const categories = useSkillCategories();
  const categoryOptions = (categories.data ?? []).map((item) => ({
    value: item.id,
    label: item.name
  }));
  const owned = useListSkillsGrouped({
    query: { select: ownedSkillIds, enabled: cvSkill === undefined }
  });
  const defaultValues: Partial<SkillFormInput> = cvSkill
    ? {
        skill_id: cvSkill.skill_id,
        category_id: category?.id ?? null
      }
    : { category_id: defaultCategoryId };

  const form = useForm<SkillFormInput, unknown, SkillFormValues>({
    resolver: zodResolver(skillFormSchema),
    defaultValues
  });

  const { isDirty, isSubmitting } = form.formState;
  useUnsavedChanges(isDirty);

  const onSubmit = form.handleSubmit(({ skill_id, ...details }) => {
    if (!cvSkill) {
      return save('added', () => addSkill({ skill_id, ...details }));
    }
    const changes = changedFields(details, defaultValues);
    return save('updated', async () => {
      if (Object.keys(changes).length > 0) await updateSkill(cvSkill.id, changes);
    });
  });

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>{cvSkill ? 'Edit skill' : 'Add skill'}</DialogTitle>
          <DialogDescription>
            A skill from the shared catalog and how well you know it.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void onSubmit(event)} noValidate className='grid gap-4'>
          <FieldGroup>
            <Controller
              control={form.control}
              name='skill_id'
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={skillId}>
                    Skill
                    <span aria-hidden className='text-destructive'>
                      *
                    </span>
                  </FieldLabel>
                  <SkillCombobox
                    id={skillId}
                    value={skill}
                    onChange={(next) => {
                      setSkill(next);
                      field.onChange(next?.id);
                    }}
                    invalid={fieldState.invalid}
                    disabled={cvSkill !== undefined}
                    ownedSkillIds={owned.data}
                  />
                  <FieldDescription>
                    {cvSkill
                      ? 'To change the skill, delete this entry and add a new one.'
                      : 'Search the catalog, or create the skill if it is missing.'}
                  </FieldDescription>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <SelectField
              control={form.control}
              name='category_id'
              label='Category'
              description='The line of your CV it is printed on.'
              options={categoryOptions}
              nullable
              nullLabel={OTHER_LABEL}
              disabled={categories.isPending}
            />
          </FieldGroup>
          <DialogFooter>
            <Button
              type='button'
              variant='outline'
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <LoadingButton type='submit' loading={isSubmitting}>
              {cvSkill ? 'Save changes' : 'Add skill'}
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AddSkillButton({
  categoryId = null,
  variant = 'default'
}: {
  categoryId?: number | null;
  variant?: 'default' | 'outline';
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant={variant}
        size={variant === 'outline' ? 'sm' : 'default'}
        onClick={() => setOpen(true)}
      >
        <Icons.add />
        Add skill
      </Button>
      {open && <SkillFormDialog defaultCategoryId={categoryId} onOpenChange={setOpen} />}
    </>
  );
}
