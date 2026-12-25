import type { Metadata } from 'next';
import { Suspense } from 'react';

import { AuthShell } from '@/features/auth/components/auth-shell';
import { ForcedPasswordChange } from '@/features/auth/components/forced-password-change';
import { SessionSync } from '@/features/auth/components/session-sync';
import { installationName } from '@/lib/server/app-config';

export const metadata: Metadata = { title: 'Choose a new password' };

export default async function ChangePasswordPage() {
  return (
    <AuthShell
      brand={await installationName()}
      title='Choose a new password'
      description='An administrator set your current password. Replace it to continue.'
    >
      <SessionSync />
      <Suspense fallback={null}>
        <ForcedPasswordChange />
      </Suspense>
    </AuthShell>
  );
}
