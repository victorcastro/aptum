import type { Metadata } from 'next';

import PageContainer from '@/components/layout/page-container';
import { CvEditorView } from '@/features/cv-editor/components/cv-editor-view';

export const metadata: Metadata = { title: 'My CV' };

export default async function Page({
  searchParams
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { diagnostic } = await searchParams;
  return (
    <PageContainer>
      <CvEditorView diagnostic={process.env.NODE_ENV === 'development' && diagnostic === 'true'} />
    </PageContainer>
  );
}
