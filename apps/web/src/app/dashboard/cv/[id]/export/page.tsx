import type { Metadata } from 'next';

import PageContainer from '@/components/layout/page-container';
import { CvExport } from '@/features/cv-export/components/cv-export';

export const metadata: Metadata = { title: 'Export CV' };

export default function Page() {
  return (
    <PageContainer pageTitle='Export CV' pageDescription='Choose a format and download your CV.'>
      <CvExport />
    </PageContainer>
  );
}
