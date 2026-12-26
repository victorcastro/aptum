import type { Metadata } from 'next';

import PageContainer from '@/components/layout/page-container';
import { CvsView } from '@/features/cvs/components/cvs-view';

export const metadata: Metadata = { title: 'My CVs' };

export default function Page() {
  return (
    <PageContainer pageTitle='My CVs' pageDescription='Keep a different CV for each type of role.'>
      <CvsView />
    </PageContainer>
  );
}
