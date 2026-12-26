'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { TextField } from '@/components/forms/form-fields';
import { Icons } from '@/components/icons';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { FieldGroup } from '@/components/ui/field';
import { InputGroupButton } from '@/components/ui/input-group';
import { LoadingButton } from '@/components/ui/loading-button';
import { INACTIVE_USER_MESSAGE } from '@/lib/api/fetcher';
import { FORGOT_PASSWORD_PATH, changePasswordPath, safeNextPath } from '@/lib/auth/constants';
import { authErrorMessage } from '../lib/errors';
import { signIn } from '@/lib/auth/session-client';
import { loginSchema, type LoginValues } from '../schemas/auth';

export function LoginForm() {
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get('next'));
  const reason = searchParams.get('reason');
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const PasswordIcon = showPassword ? Icons.eyeOff : Icons.eye;

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' }
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      const user = await signIn(values);
      setLeaving(true);
      window.location.assign(user.must_change_password ? changePasswordPath(nextPath) : nextPath);
    } catch (err) {
      setError(authErrorMessage(err));
    }
  });

  return (
    <form
      method='post'
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      className='flex flex-col gap-4'
    >
      {reason === 'inactive' && !error && (
        <Alert variant='destructive'>
          <Icons.lock />
          <AlertTitle>Account deactivated</AlertTitle>
          <AlertDescription>
            {INACTIVE_USER_MESSAGE} Ask your administrator if you think this is a mistake.
          </AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant='destructive'>
          <Icons.alertCircle />
          <AlertTitle>Could not sign in</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <FieldGroup>
        <TextField
          control={form.control}
          name='email'
          label='Email'
          type='email'
          autoComplete='username'
          required
        />
        <TextField
          control={form.control}
          name='password'
          label='Password'
          type={showPassword ? 'text' : 'password'}
          autoComplete='current-password'
          autoCapitalize='none'
          spellCheck={false}
          required
          endAddon={
            <InputGroupButton
              size='icon-xs'
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((shown) => !shown)}
            >
              <PasswordIcon />
            </InputGroupButton>
          }
        />
        <Link
          href={FORGOT_PASSWORD_PATH}
          className='text-muted-foreground hover:text-primary -mt-2 self-end text-sm underline-offset-4 hover:underline'
        >
          Forgot your password?
        </Link>
      </FieldGroup>
      <LoadingButton
        type='submit'
        className='w-full'
        loading={form.formState.isSubmitting || leaving}
      >
        Sign in
      </LoadingButton>
    </form>
  );
}
