import type { Metadata } from 'next';

import PageContainer from '@/components/layout/page-container';
import { AdminGuard } from '@/features/admin/components/admin-guard';
import { CatalogView } from '@/features/catalog/components/catalog-view';
import { CATALOG_MODERATION } from '@/features/catalog/lib/catalog-permissions';

export const metadata: Metadata = { title: 'Catalog' };

export default function Page() {
  return (
    <PageContainer
      pageTitle='Catalog'
      pageDescription='Companies, skills and industries shared by every Aptum user.'
    >
      <AdminGuard permissions={CATALOG_MODERATION}>
        <CatalogView />
      </AdminGuard>
    </PageContainer>
  );
}
