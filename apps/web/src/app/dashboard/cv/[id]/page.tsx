import type { Metadata } from 'next';

import PageContainer from '@/components/layout/page-container';
import { CvEditorView } from '@/features/cv-editor/components/cv-editor-view';

export const metadata: Metadata = { title: 'My CV' };

export default function Page() {
  return (
    <PageContainer>
      <CvEditorView />
    </PageContainer>
  );
}
