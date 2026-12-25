import type { Metadata } from 'next';

import PageContainer from '@/components/layout/page-container';
import { AdminGuard } from '@/features/admin/components/admin-guard';
import { AuditLogTable } from '@/features/admin/components/audit-log-table';

export const metadata: Metadata = { title: 'Audit log' };

export default function Page() {
  return (
    <PageContainer
      pageTitle='Audit log'
      pageDescription='Who changed the shared catalog and user accounts, and what changed.'
    >
      <AdminGuard permissions={['audit:read']}>
        <AuditLogTable />
      </AdminGuard>
    </PageContainer>
  );
}
