import type { Metadata } from 'next';
import { Suspense } from 'react';

import PageContainer from '@/components/layout/page-container';
import { CvExport } from '@/features/cv/components/cv-export';

export const metadata: Metadata = { title: 'Export CV' };

export default function Page() {
  return (
    <PageContainer pageTitle='Export CV' pageDescription='Choose a format and download your CV.'>
      <Suspense>
        <CvExport />
      </Suspense>
    </PageContainer>
  );
}
