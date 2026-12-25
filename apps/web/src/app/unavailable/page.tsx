import type { Metadata } from 'next';
import { connection } from 'next/server';

import { AuthShell } from '@/features/auth/components/auth-shell';
import { RetryButton } from '@/features/unavailable/components/retry-button';
import { readSetupStatus } from '@/lib/server/setup-state';

export const metadata: Metadata = { title: 'Not available' };

const DATABASE = {
  title: 'The database is not answering',
  help: 'If you manage this server, check that the database is running and that Aptum can reach it.'
};
const API = {
  title: 'Aptum is not answering',
  help: 'If you manage this server, check the server logs and the API_URL setting of the web server.'
};

export default async function UnavailablePage() {
  await connection();
  const result = await readSetupStatus();
  const text = result.kind === 'unavailable' && result.reason === 'database' ? DATABASE : API;

  return (
    <AuthShell title={text.title} description='It may still be starting. Try again in a moment.'>
      <p className='text-muted-foreground text-sm'>{text.help}</p>
      <RetryButton />
    </AuthShell>
  );
}
