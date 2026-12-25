import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';

import { AuthShell } from '@/features/auth/components/auth-shell';
import { SetupWizard } from '@/features/setup/components/setup-wizard';
import { LOGIN_PATH, SETUP_PATH, unavailablePath } from '@/lib/auth/constants';
import { readSetupStatus } from '@/lib/server/setup-state';

export const metadata: Metadata = { title: 'Set up Aptum' };

export default async function SetupPage() {
  await connection();
  const result = await readSetupStatus();
  if (result.kind === 'unavailable') redirect(unavailablePath(SETUP_PATH));
  const { status } = result;
  if (status.state === 'installed') redirect(LOGIN_PATH);

  return (
    <AuthShell
      wide
      title='Set up Aptum'
      description={`Configure this installation. Version ${process.env.NEXT_PUBLIC_APP_VERSION}.`}
    >
      <SetupWizard initialStatus={status} />
    </AuthShell>
  );
}
