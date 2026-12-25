import type { Metadata } from 'next';
import { Suspense } from 'react';

import PageContainer from '@/components/layout/page-container';
import { OpenCurrentCv } from '@/features/profiles/components/open-current-cv';

export const metadata: Metadata = { title: 'My CV' };

export default function Page() {
  return (
    <PageContainer>
      <Suspense>
        <OpenCurrentCv />
      </Suspense>
    </PageContainer>
  );
}
