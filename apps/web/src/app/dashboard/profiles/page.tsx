import type { Metadata } from 'next';

import PageContainer from '@/components/layout/page-container';
import { ProfilesView } from '@/features/profiles/components/profiles-view';

export const metadata: Metadata = { title: 'Profiles' };

export default function Page() {
  return (
    <PageContainer
      pageTitle='Profiles'
      pageDescription='Keep a different CV for each type of role.'
    >
      <ProfilesView />
    </PageContainer>
  );
}
