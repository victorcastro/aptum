'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { ActiveField, MonthField, RichTextField, TextField } from '@/components/forms/form-fields';
import { Icons } from '@/components/icons';
import type { FormFocus } from '@/components/section/form-focus';
import { FormSheet } from '@/components/section/form-sheet';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { ImproveTextButton } from '@/features/ai-writing/components/improve-text-button';
import { useSectionSave } from '@/features/cvs/hooks/use-current-cv';
import { addProject, updateProject } from '@/lib/api/generated/endpoints/cvs/cvs';
import type { ProjectRead } from '@/lib/api/generated/models';
import { changedFields } from '@/lib/schemas';
import {
  projectFormSchema,
  type ProjectFormInput,
  type ProjectFormValues
} from '../schemas/project';

const blankValues: ProjectFormInput = {
  name: '',
  description: null,
  url: null,
  start_date: null,
  end_date: null,
  is_active: true
};

interface ProjectFormSheetProps {
  project?: ProjectRead;
  focus?: FormFocus;
  onOpenChange: (open: boolean) => void;
}

export function ProjectFormSheet({ project, focus, onOpenChange }: ProjectFormSheetProps) {
  const save = useSectionSave('Project', () => onOpenChange(false));
  const [hasNewText, setHasNewText] = useState(false);
  const defaultValues: ProjectFormInput = project
    ? {
        name: project.name,
        description: project.description,
        url: project.url,
        start_date: project.start_date,
        end_date: project.end_date,
        is_active: project.is_active
      }
    : blankValues;

  const form = useForm<ProjectFormInput, unknown, ProjectFormValues>({
    resolver: zodResolver(projectFormSchema),
    defaultValues
  });

  const onSubmit = form.handleSubmit((values) => {
    if (!project) return save('added', () => addProject(values));
    const changes = changedFields(values, defaultValues);
    return save('updated', async () => {
      if (Object.keys(changes).length > 0) await updateProject(project.id, changes);
    });
  });

  return (
    <FormSheet
      open
      focus={focus}
      onOpenChange={onOpenChange}
      title={project ? 'Edit project' : 'Add project'}
      description='Something you built or contributed to. Dates are month and year only.'
      submitLabel={project ? 'Save changes' : 'Add project'}
      isSubmitting={form.formState.isSubmitting}
      dirty={form.formState.isDirty}
      hasNewText={hasNewText}
      onSubmit={onSubmit}
      footerStart={<ActiveField control={form.control} name='is_active' />}
    >
      <FieldGroup>
        <TextField control={form.control} name='name' label='Name' maxLength={255} required />
        <RichTextField
          control={form.control}
          name='description'
          label='Description'
          placeholder='What it does and what your part was.'
          className='min-h-36'
          emptyAsNull
          action={
            <ImproveTextButton
              kind='project_description'
              label='Description'
              highlighted={focus?.textKind === 'project_description'}
              getSource={() => {
                const { name, description } = form.getValues();
                return { current: [description ?? ''], role: name };
              }}
              onUse={([text]) => {
                form.setValue('description', text, { shouldDirty: true });
                setHasNewText(true);
              }}
            />
          }
        />
        <TextField
          control={form.control}
          name='url'
          label='URL'
          type='url'
          placeholder='https://'
          maxLength={500}
          emptyAsNull
        />
        <div className='grid gap-4 sm:grid-cols-2'>
          <MonthField control={form.control} name='start_date' label='Start' />
          <MonthField control={form.control} name='end_date' label='End' placeholder='Ongoing' />
        </div>
      </FieldGroup>
    </FormSheet>
  );
}

export function AddProjectButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Icons.add />
        Add project
      </Button>
      {open && <ProjectFormSheet onOpenChange={setOpen} />}
    </>
  );
}
