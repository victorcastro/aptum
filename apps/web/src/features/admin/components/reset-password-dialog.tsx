'use client';

import { zodResolver } from '@hookform/resolvers/zod';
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
import { LoadingButton } from '@/components/ui/loading-button';
import { PASSWORD_HINT } from '@/features/auth/schemas/auth';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { errorMessage, fieldErrors } from '@/lib/api/errors';
import { resetPassword } from '@/lib/api/generated/endpoints/admin/admin';
import type { AdminUserRead } from '@/lib/api/generated/models';
import { resetPasswordSchema, type ResetPasswordValues } from '../schemas/user';

export function ResetPasswordDialog({
  user,
  onClose
}: {
  user: AdminUserRead;
  onClose: () => void;
}) {
  const form = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '' }
  });
  const { isDirty, isSubmitting } = form.formState;
  useUnsavedChanges(isDirty);

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await resetPassword(user.id, values);
      toast.success(`Password of ${user.email} reset`);
      onClose();
    } catch (error) {
      const rejected = fieldErrors(error).password;
      if (rejected) form.setError('password', { message: rejected }, { shouldFocus: true });
      else toast.error(errorMessage(error, 'Could not reset the password'));
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent showCloseButton={!isSubmitting}>
        <DialogHeader>
          <DialogTitle>Reset password</DialogTitle>
          <DialogDescription className='break-words'>
            Set a temporary password for {user.email}. They are signed out everywhere and choose a
            new one the next time they sign in.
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
              Reset password
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
