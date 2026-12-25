import type { Metadata } from 'next';

import PageContainer from '@/components/layout/page-container';
import { AdminGuard } from '@/features/admin/components/admin-guard';
import { RolesView } from '@/features/roles/components/roles-view';

export const metadata: Metadata = { title: 'Roles' };

export default function Page() {
  return (
    <PageContainer
      pageTitle='Roles'
      pageDescription='Named sets of permissions that can be given to users.'
    >
      <AdminGuard permissions={['role:read']}>
        <RolesView />
      </AdminGuard>
    </PageContainer>
  );
}
