import type { Metadata } from 'next';
import { Suspense } from 'react';

import { AuthShell } from '@/features/auth/components/auth-shell';
import { LoginForm } from '@/features/auth/components/login-form';
import { installationName } from '@/lib/server/app-config';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage() {
  return (
    <AuthShell
      brand={await installationName()}
      title='Sign in'
      description='Access your CV workspace.'
    >
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
