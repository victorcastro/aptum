'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useId } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';

import { TextField } from '@/components/forms/form-fields';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle
} from '@/components/ui/field';
import { LoadingButton } from '@/components/ui/loading-button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { errorMessage, fieldErrors } from '@/lib/api/errors';
import { ApiError } from '@/lib/api/fetcher';
import { createMyCv, renameMyCv } from '@/lib/api/generated/endpoints/cvs/cvs';
import type { CVSummary } from '@/lib/api/generated/models';
import { useInvalidateCvs } from '../hooks/use-cvs';
import { openCv } from '../lib/switch-cv';
import { cvFormSchema, type CvFormInput, type CvFormValues } from '../schemas/cv-form';

const REPEATED_NAME_DETAIL = 'A CV with that name already exists';

function nameError(error: unknown): string | undefined {
  if (error instanceof ApiError && error.status === 409 && error.message === REPEATED_NAME_DETAIL) {
    return error.message;
  }
  return fieldErrors(error).name;
}

const START_OPTIONS = [
  {
    value: 'copy',
    title: 'Copy a CV you have',
    detail: 'Comes filled in. Changes here do not affect the original.'
  },
  { value: 'empty', title: 'Start empty', detail: 'You fill it in step by step.' }
];

interface CvFormDialogProps {
  cv?: CVSummary;
  cvs: CVSummary[];
  currentId?: string;
  onClose: () => void;
}

export function CvFormDialog({ cv, cvs, currentId, onClose }: CvFormDialogProps) {
  const sourceId = useId();
  const invalidateCvs = useInvalidateCvs();
  const form = useForm<CvFormInput, unknown, CvFormValues>({
    resolver: zodResolver(cvFormSchema),
    defaultValues: {
      name: cv?.name ?? '',
      source: currentId ?? ''
    }
  });
  const { isDirty, isSubmitting } = form.formState;
  useUnsavedChanges(isDirty);
  const source = useWatch({ control: form.control, name: 'source' });
  const fallbackSource = cvs.some((item) => item.id === currentId)
    ? (currentId ?? '')
    : (cvs[0]?.id ?? '');

  useEffect(() => {
    const exists = (id: string) => cvs.some((item) => item.id === id);
    const source = form.getValues('source');
    if (source === '' || exists(source)) return;
    form.setValue('source', currentId && exists(currentId) ? currentId : '');
  }, [form, cvs, currentId]);

  const onSubmit = form.handleSubmit(async ({ name, source }) => {
    try {
      if (cv) {
        await renameMyCv(cv.id, { name });
        await invalidateCvs();
        toast.success('CV renamed');
        onClose();
        return;
      }
      const created = await createMyCv({
        name,
        source_cv_id: source === '' ? null : source
      });
      openCv(created);
    } catch (error) {
      const message = nameError(error);
      if (message) {
        form.setError('name', { message }, { shouldFocus: true });
        return;
      }
      toast.error(errorMessage(error, cv ? 'Could not rename the CV' : 'Could not create the CV'));
      void invalidateCvs();
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent showCloseButton={!isSubmitting}>
        <DialogHeader>
          <DialogTitle>{cv ? 'Rename CV' : 'New CV'}</DialogTitle>
          <DialogDescription>
            {cv
              ? 'The name is only for you. It is never printed on the CV.'
              : 'Make one CV for each kind of job you apply to.'}
          </DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={(event) => void onSubmit(event)} className='flex flex-col gap-4'>
          <TextField
            control={form.control}
            name='name'
            label='CV name'
            required
            placeholder='e.g. Frontend Developer'
            autoComplete='off'
            description={cv ? undefined : 'Only you see this name. It is not printed on the CV.'}
          />
          {!cv && (
            <FieldSet>
              <FieldLegend variant='label'>How do you want to start?</FieldLegend>
              <RadioGroup
                value={source === '' ? 'empty' : 'copy'}
                onValueChange={(value) =>
                  form.setValue('source', value === 'copy' ? fallbackSource : '', {
                    shouldDirty: true
                  })
                }
              >
                {START_OPTIONS.map((option) => (
                  <FieldLabel key={option.value} htmlFor={`${sourceId}-${option.value}`}>
                    <Field orientation='horizontal'>
                      <RadioGroupItem value={option.value} id={`${sourceId}-${option.value}`} />
                      <FieldContent>
                        <FieldTitle>{option.title}</FieldTitle>
                        <FieldDescription>{option.detail}</FieldDescription>
                      </FieldContent>
                    </Field>
                  </FieldLabel>
                ))}
              </RadioGroup>
              {source !== '' && (
                <Field>
                  <FieldLabel htmlFor={sourceId}>CV to copy</FieldLabel>
                  <NativeSelect id={sourceId} className='w-full' {...form.register('source')}>
                    {cvs.map((item) => (
                      <NativeSelectOption key={item.id} value={String(item.id)}>
                        {item.name}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Field>
              )}
            </FieldSet>
          )}
          <DialogFooter>
            <Button type='button' variant='outline' disabled={isSubmitting} onClick={onClose}>
              Cancel
            </Button>
            <LoadingButton type='submit' loading={isSubmitting}>
              {cv ? 'Save' : 'Create CV'}
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
