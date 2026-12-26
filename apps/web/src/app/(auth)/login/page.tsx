import type { Metadata } from 'next';
import { Suspense } from 'react';

import { AuthShell } from '@/features/auth/components/auth-shell';
import { DemoAccounts } from '@/features/auth/components/demo-accounts';
import { LoginForm } from '@/features/auth/components/login-form';
import { SessionExpiredNotice } from '@/features/auth/components/session-expired-notice';
import { installationName } from '@/lib/server/app-config';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage() {
  return (
    <AuthShell
      brand={await installationName()}
      title='Sign in'
      description='Access your CV workspace.'
      notice={
        <Suspense fallback={null}>
          <SessionExpiredNotice />
        </Suspense>
      }
      aside={process.env.NODE_ENV === 'development' ? <DemoAccounts /> : undefined}
    >
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
