import type { Metadata } from 'next';

import PageContainer from '@/components/layout/page-container';
import { AdminGuard } from '@/features/admin/components/admin-guard';
import { SystemView } from '@/features/system/components/system-view';

export const metadata: Metadata = { title: 'System info' };

export default function Page() {
  return (
    <PageContainer
      pageTitle='System info'
      pageDescription='Technical details to recognize this installation and to ask for support.'
    >
      <AdminGuard permissions={['system:read']}>
        <SystemView />
      </AdminGuard>
    </PageContainer>
  );
}
