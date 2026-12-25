import type { Metadata } from 'next';

import PageContainer from '@/components/layout/page-container';
import { CvProfileView } from '@/features/cv-profile/components/cv-profile-view';

export const metadata: Metadata = { title: 'My CV' };

export default async function Page({
  searchParams
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { diagnostic } = await searchParams;
  return (
    <PageContainer>
      <CvProfileView diagnostic={process.env.NODE_ENV === 'development' && diagnostic === 'true'} />
    </PageContainer>
  );
}
