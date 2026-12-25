'use client';

import { useId, useState } from 'react';
import { toast } from 'sonner';

import { useAnalyticsConsent } from '@/components/analytics/use-analytics-consent';
import { Icons } from '@/components/icons';
import { ThemeModeToggle } from '@/components/themes/theme-mode-toggle';
import { ThemeSelector } from '@/components/themes/theme-selector';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { ChangePasswordForm } from '@/features/auth/components/change-password-form';
import { useUnsavedChangesWarning } from '@/features/auth/hooks/use-unsaved-changes-warning';
import { endSession } from '@/features/auth/lib/session-client';
import { BackupCard } from '@/features/backup/components/backup-card';
import { gaId, setConsent } from '@/lib/analytics';
import { errorMessage } from '@/lib/api/errors';
import { useReadCurrentUser, useRevokeMySessions } from '@/lib/api/generated/endpoints/users/users';

function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <Alert variant='destructive'>
      <Icons.alertCircle />
      <AlertTitle>Could not load this setting</AlertTitle>
      <AlertDescription>
        {errorMessage(error)}
        <div className='mt-3'>
          <Button size='sm' variant='outline' onClick={onRetry}>
            <Icons.refresh />
            Try again
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  );
}

function SignOutEverywhere({ disabled }: { disabled: boolean }) {
  const revoke = useRevokeMySessions();
  const [open, setOpen] = useState(false);
  const warning = useUnsavedChangesWarning(open);

  const onConfirm = () =>
    revoke.mutate(undefined, {
      onSuccess: () => void endSession('signed-out'),
      onError: (error) => {
        toast.error(errorMessage(error));
        setOpen(false);
      }
    });

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger
        disabled={disabled}
        render={
          <Button
            variant='outline'
            className='text-destructive hover:text-destructive dark:hover:text-destructive'
          />
        }
      >
        <Icons.lock />
        Sign out everywhere
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Sign out of every device?</AlertDialogTitle>
          <AlertDialogDescription>
            This account is signed out on every browser and device where it is open, this one
            included. Use it if you signed in on a shared or lost device.
            {warning && <span className='text-destructive mt-2 block'>{warning}</span>}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={revoke.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction variant='destructive' disabled={revoke.isPending} onClick={onConfirm}>
            Sign out everywhere
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function AccountCard() {
  const user = useReadCurrentUser();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const signOutWarning = useUnsavedChangesWarning(signOutOpen);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Account</CardTitle>
        <CardDescription>The account you signed in with.</CardDescription>
      </CardHeader>
      <CardContent className='flex flex-col gap-4'>
        {user.isPending && <Skeleton className='h-10 w-full' />}
        {user.isError && <LoadError error={user.error} onRetry={() => void user.refetch()} />}
        {user.data && (
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <div className='min-w-0'>
              <p className='text-muted-foreground text-xs'>Login email</p>
              <p className='truncate text-sm'>{user.data.email}</p>
            </div>
            <div className='flex items-center gap-2'>
              <Badge variant='outline'>{user.data.role}</Badge>
              <Badge variant={user.data.is_active ? 'secondary' : 'destructive'}>
                {user.data.is_active ? 'Active' : 'Inactive'}
              </Badge>
            </div>
          </div>
        )}
        <div className='flex flex-wrap justify-end gap-2'>
          <SignOutEverywhere disabled={signingOut || !user.data} />
          <AlertDialog open={signOutOpen} onOpenChange={setSignOutOpen}>
            <AlertDialogTrigger
              render={
                <Button
                  variant='outline'
                  className='text-destructive hover:text-destructive dark:hover:text-destructive'
                />
              }
            >
              <Icons.logout />
              Sign out
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Sign out of this account?</AlertDialogTitle>
                <AlertDialogDescription>
                  You will need to sign in again on this browser.
                  {signOutWarning && (
                    <span className='text-destructive mt-2 block'>{signOutWarning}</span>
                  )}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={signingOut}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  variant='destructive'
                  disabled={signingOut}
                  onClick={() => {
                    setSigningOut(true);
                    void endSession('signed-out');
                  }}
                >
                  Sign out
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </CardContent>
    </Card>
  );
}

function PasswordCard() {
  const { data: user } = useReadCurrentUser();
  if (!user) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Password</CardTitle>
        <CardDescription>
          Changing it signs you out on every other browser and device.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ChangePasswordForm
          email={user.email}
          className='self-end'
          onChanged={() => void toast.success('Password changed')}
        />
      </CardContent>
    </Card>
  );
}

function AppearanceCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Appearance</CardTitle>
        <CardDescription>Light or dark mode and the color theme of the app.</CardDescription>
      </CardHeader>
      <CardContent className='flex flex-wrap items-center gap-2'>
        <ThemeModeToggle />
        <ThemeSelector />
      </CardContent>
    </Card>
  );
}

function PrivacyCard() {
  const switchId = useId();
  const consent = useAnalyticsConsent();
  if (consent === undefined || !gaId()) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Privacy</CardTitle>
        <CardDescription>Cookies stored in this browser.</CardDescription>
      </CardHeader>
      <CardContent>
        <Field orientation='horizontal'>
          <div className='flex flex-1 flex-col gap-0.5'>
            <FieldLabel htmlFor={switchId}>Analytics cookies</FieldLabel>
            <FieldDescription>
              Google Analytics, to understand how Aptum is used. No ads.
            </FieldDescription>
          </div>
          <Switch
            id={switchId}
            checked={consent === 'granted'}
            onCheckedChange={(checked) => setConsent(checked ? 'granted' : 'denied')}
          />
        </Field>
      </CardContent>
    </Card>
  );
}

export function SettingsView() {
  return (
    <div className='grid max-w-3xl gap-4'>
      <AccountCard />
      <PasswordCard />
      <BackupCard />
      <AppearanceCard />
      <PrivacyCard />
    </div>
  );
}
