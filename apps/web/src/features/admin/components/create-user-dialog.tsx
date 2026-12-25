'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { useForm, useFormState } from 'react-hook-form';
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
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { LoadingButton } from '@/components/ui/loading-button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { PASSWORD_HINT } from '@/features/auth/schemas/auth';
import { roleAssignBlock } from '@/features/roles/lib/role-policy';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { errorMessage, fieldErrors } from '@/lib/api/errors';
import { ApiError } from '@/lib/api/fetcher';
import { createUser } from '@/lib/api/generated/endpoints/admin/admin';
import type { CurrentUserRead, RoleRead } from '@/lib/api/generated/models';
import { useAfterUserChange } from '../hooks/use-after-user-change';
import { createUserSchema, type CreateUserValues } from '../schemas/user';

const DEFAULT_ROLE = 'user';

interface CreateUserDialogProps {
  me: CurrentUserRead | undefined;
  roles: RoleRead[];
  onClose: () => void;
}

export function CreateUserDialog({ me, roles, onClose }: CreateUserDialogProps) {
  const roleId = useId();
  const afterChange = useAfterUserChange();
  const form = useForm<CreateUserValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { email: '', role: DEFAULT_ROLE, password: '' }
  });
  const { isDirty, isSubmitting, errors } = useFormState({ control: form.control });
  useUnsavedChanges(isDirty);

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const created = await createUser(values);
      toast.success(`${created.email} created`);
      onClose();
      await afterChange();
    } catch (error) {
      const rejected = fieldErrors(error);
      const emailError =
        error instanceof ApiError && error.status === 409 ? error.message : rejected.email;
      if (emailError) {
        form.setError('email', { message: emailError }, { shouldFocus: true });
      } else if (error instanceof ApiError && error.status === 404) {
        form.setError('role', { message: error.message }, { shouldFocus: true });
        await afterChange();
      } else if (rejected.password) {
        form.setError('password', { message: rejected.password }, { shouldFocus: true });
      } else {
        toast.error(errorMessage(error, 'Could not create the user'));
      }
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent className='max-h-[90vh] overflow-y-auto' showCloseButton={!isSubmitting}>
        <DialogHeader>
          <DialogTitle>New user</DialogTitle>
          <DialogDescription>
            Aptum does not send emails: give the temporary password to the user yourself. They
            choose a new one the first time they sign in.
          </DialogDescription>
        </DialogHeader>
        <form
          method='post'
          noValidate
          onSubmit={(event) => void onSubmit(event)}
          className='flex flex-col gap-4'
        >
          <TextField
            control={form.control}
            name='email'
            label='Email'
            type='email'
            autoComplete='off'
            required
          />
          <Field data-invalid={Boolean(errors.role)}>
            <FieldLabel htmlFor={roleId}>Role</FieldLabel>
            <NativeSelect id={roleId} className='w-full' {...form.register('role')}>
              {roles.length === 0 && (
                <NativeSelectOption value={DEFAULT_ROLE}>{DEFAULT_ROLE}</NativeSelectOption>
              )}
              {roles.map((role) => (
                <NativeSelectOption
                  key={role.id}
                  value={role.name}
                  disabled={roleAssignBlock(me, role) !== null}
                >
                  {role.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <FieldDescription>
              You can only grant roles whose permissions you have.
            </FieldDescription>
            <FieldError errors={[errors.role]} />
          </Field>
          <TextField
            control={form.control}
            name='password'
            label='Temporary password'
            type='password'
            autoComplete='new-password'
            description={PASSWORD_HINT}
            required
          />
          <DialogFooter>
            <Button type='button' variant='outline' disabled={isSubmitting} onClick={onClose}>
              Cancel
            </Button>
            <LoadingButton type='submit' loading={isSubmitting}>
              Create user
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
