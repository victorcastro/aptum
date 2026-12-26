import type { Metadata } from 'next';

import PageContainer from '@/components/layout/page-container';
import { SettingsView } from '@/features/settings/components/settings-view';

export const metadata: Metadata = { title: 'Settings' };

export default function Page() {
  return (
    <PageContainer pageTitle='Settings' pageDescription='Your AI key and your preferences.'>
      <SettingsView />
    </PageContainer>
  );
}
