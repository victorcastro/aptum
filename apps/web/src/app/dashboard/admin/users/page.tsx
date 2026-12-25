import type { Metadata } from 'next';

import PageContainer from '@/components/layout/page-container';
import { AdminGuard } from '@/features/admin/components/admin-guard';
import { UsersTable } from '@/features/admin/components/users-table';

export const metadata: Metadata = { title: 'Users' };

export default function Page() {
  return (
    <PageContainer
      pageTitle='Users'
      pageDescription='Accounts, their roles and whether they can sign in.'
    >
      <AdminGuard permissions={['user:list_read']}>
        <UsersTable />
      </AdminGuard>
    </PageContainer>
  );
}
