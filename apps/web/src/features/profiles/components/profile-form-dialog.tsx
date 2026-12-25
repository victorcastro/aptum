'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useId } from 'react';
import { useForm } from 'react-hook-form';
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
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { LoadingButton } from '@/components/ui/loading-button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { errorMessage, fieldErrors } from '@/lib/api/errors';
import { ApiError } from '@/lib/api/fetcher';
import { createMyProfile, renameMyProfile } from '@/lib/api/generated/endpoints/profiles/profiles';
import type { ProfileSummary } from '@/lib/api/generated/models';
import { useInvalidateProfiles } from '../hooks/use-profiles';
import { openProfile } from '../lib/switch-profile';
import {
  profileFormSchema,
  type ProfileFormInput,
  type ProfileFormValues
} from '../schemas/profile-form';

const REPEATED_NAME_DETAIL = 'A profile with that name already exists';

function nameError(error: unknown): string | undefined {
  if (error instanceof ApiError && error.status === 409 && error.message === REPEATED_NAME_DETAIL) {
    return error.message;
  }
  return fieldErrors(error).name;
}

interface ProfileFormDialogProps {
  profile?: ProfileSummary;
  profiles: ProfileSummary[];
  currentId?: number;
  onClose: () => void;
}

export function ProfileFormDialog({
  profile,
  profiles,
  currentId,
  onClose
}: ProfileFormDialogProps) {
  const sourceId = useId();
  const invalidateProfiles = useInvalidateProfiles();
  const form = useForm<ProfileFormInput, unknown, ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      name: profile?.name ?? '',
      source: currentId === undefined ? '' : String(currentId)
    }
  });
  const { isDirty, isSubmitting } = form.formState;
  useUnsavedChanges(isDirty);

  useEffect(() => {
    const exists = (id: string) => profiles.some((item) => String(item.id) === id);
    const source = form.getValues('source');
    if (source === '' || exists(source)) return;
    const current = String(currentId);
    form.setValue('source', exists(current) ? current : '');
  }, [form, profiles, currentId]);

  const onSubmit = form.handleSubmit(async ({ name, source }) => {
    try {
      if (profile) {
        await renameMyProfile(profile.id, { name });
        await invalidateProfiles();
        toast.success('Profile renamed');
        onClose();
        return;
      }
      const created = await createMyProfile({
        name,
        source_profile_id: source === '' ? null : Number(source)
      });
      openProfile(created);
    } catch (error) {
      const message = nameError(error);
      if (message) {
        form.setError('name', { message }, { shouldFocus: true });
        return;
      }
      toast.error(
        errorMessage(
          error,
          profile ? 'Could not rename the profile' : 'Could not create the profile'
        )
      );
      void invalidateProfiles();
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent showCloseButton={!isSubmitting}>
        <DialogHeader>
          <DialogTitle>{profile ? 'Rename profile' : 'Add profile'}</DialogTitle>
          <DialogDescription>
            {profile
              ? 'The name is only for you. It is never printed on the CV.'
              : "Create one profile for each role you're targeting. Each has its own CV, and the name is never printed on it."}
          </DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={(event) => void onSubmit(event)} className='flex flex-col gap-4'>
          <TextField
            control={form.control}
            name='name'
            label='Profile name'
            required
            placeholder='e.g. iOS Developer'
            autoComplete='off'
          />
          {!profile && (
            <Field>
              <FieldLabel htmlFor={sourceId}>Start from</FieldLabel>
              <NativeSelect id={sourceId} className='w-full' {...form.register('source')}>
                {profiles.map((item) => (
                  <NativeSelectOption key={item.id} value={String(item.id)}>
                    Copy of {item.name}
                  </NativeSelectOption>
                ))}
                <NativeSelectOption value=''>Empty CV</NativeSelectOption>
              </NativeSelect>
              <FieldDescription>
                A copy is independent: editing one CV never changes the other.
              </FieldDescription>
            </Field>
          )}
          <DialogFooter>
            <Button type='button' variant='outline' disabled={isSubmitting} onClick={onClose}>
              Cancel
            </Button>
            <LoadingButton type='submit' loading={isSubmitting}>
              {profile ? 'Save' : 'Create profile'}
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
