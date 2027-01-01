import type { Metadata } from 'next';

import PageContainer from '@/components/layout/page-container';
import { AiAssistantView } from '@/features/ai-settings/components/ai-assistant-view';

export const metadata: Metadata = { title: 'AI Assistant' };

export default function Page() {
  return (
    <PageContainer
      pageTitle='AI Assistant'
      pageDescription='Turn it on, connect it with your API key and choose its model.'
    >
      <AiAssistantView />
    </PageContainer>
  );
}
