'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { TextField } from '@/components/forms/form-fields';
import { Icons } from '@/components/icons';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { FieldGroup } from '@/components/ui/field';
import { LoadingButton } from '@/components/ui/loading-button';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { errorMessage, fieldErrors } from '@/lib/api/errors';
import { ApiError } from '@/lib/api/fetcher';
import { changeMyPassword } from '@/lib/api/generated/endpoints/users/users';
import { changePasswordSchema, PASSWORD_HINT, type ChangePasswordValues } from '../schemas/auth';

const SAME_PASSWORD_DETAIL = 'New password must be different';

const EMPTY: ChangePasswordValues = {
  current_password: '',
  new_password: '',
  confirm_password: ''
};

interface ChangePasswordFormProps {
  email: string;
  onChanged: () => void | Promise<void>;
  className?: string;
}

export function ChangePasswordForm({ email, onChanged, className }: ChangePasswordFormProps) {
  const [error, setError] = useState<string | null>(null);
  const form = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: EMPTY
  });
  useUnsavedChanges(form.formState.isDirty);

  const onSubmit = form.handleSubmit(async ({ current_password, new_password }) => {
    setError(null);
    try {
      await changeMyPassword({ current_password, new_password });
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        const field = err.message === SAME_PASSWORD_DETAIL ? 'new_password' : 'current_password';
        form.setError(field, { message: err.message }, { shouldFocus: true });
        return;
      }
      const rejected = fieldErrors(err).new_password;
      if (rejected) form.setError('new_password', { message: rejected }, { shouldFocus: true });
      else setError(errorMessage(err, 'Could not change the password'));
      return;
    }
    form.reset(EMPTY);
    await onChanged();
  });

  return (
    <form
      method='post'
      noValidate
      onSubmit={(event) => void onSubmit(event)}
      className='flex flex-col gap-4'
    >
      {error && (
        <Alert variant='destructive'>
          <Icons.alertCircle />
          <AlertTitle>Could not change the password</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <input type='text' name='username' autoComplete='username' value={email} readOnly hidden />
      <FieldGroup>
        <TextField
          control={form.control}
          name='current_password'
          label='Current password'
          type='password'
          autoComplete='current-password'
          required
        />
        <TextField
          control={form.control}
          name='new_password'
          label='New password'
          type='password'
          autoComplete='new-password'
          description={PASSWORD_HINT}
          required
        />
        <TextField
          control={form.control}
          name='confirm_password'
          label='Confirm new password'
          type='password'
          autoComplete='new-password'
          required
        />
      </FieldGroup>
      <LoadingButton type='submit' className={className} loading={form.formState.isSubmitting}>
        Change password
      </LoadingButton>
    </form>
  );
}
