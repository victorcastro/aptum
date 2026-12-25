import type { Metadata } from 'next';

import PageContainer from '@/components/layout/page-container';
import { TailorCv } from '@/features/ats/components/tailor-cv';

export const metadata: Metadata = { title: 'Tailor CV to a job' };

export default function Page() {
  return (
    <PageContainer
      pageTitle='Tailor CV to a job'
      pageDescription='Check your ATS CV against a job description and download it.'
    >
      <TailorCv />
    </PageContainer>
  );
}
