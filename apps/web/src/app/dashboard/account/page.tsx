import type { Metadata } from 'next';

import PageContainer from '@/components/layout/page-container';
import { AccountView } from '@/features/settings/components/account-view';

export const metadata: Metadata = { title: 'Account' };

export default function Page() {
  return (
    <PageContainer pageTitle='Account' pageDescription='Your sign-in and your sessions.'>
      <AccountView />
    </PageContainer>
  );
}
