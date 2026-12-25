import type { Metadata } from 'next';
import Link from 'next/link';

import { buttonVariants } from '@/components/ui/button';
import { AuthShell } from '@/features/auth/components/auth-shell';
import { LOGIN_PATH } from '@/lib/auth/constants';
import { installationName } from '@/lib/server/app-config';

export const metadata: Metadata = { title: 'Forgot your password?' };

export default async function ForgotPasswordPage() {
  return (
    <AuthShell
      brand={await installationName()}
      title='Forgot your password?'
      description='Ask the administrator of this installation to reset it.'
    >
      <div className='text-muted-foreground flex flex-col gap-3 text-sm'>
        <p>
          They will give you a temporary password, and you will choose a new one when you sign in.
        </p>
        <p>
          If you are the administrator, you can recover access from the server with the command
          described in the server documentation.
        </p>
      </div>
      <Link href={LOGIN_PATH} className={buttonVariants({ variant: 'outline' })}>
        Back to sign in
      </Link>
    </AuthShell>
  );
}
