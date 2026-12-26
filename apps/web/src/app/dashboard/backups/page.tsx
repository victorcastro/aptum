import type { Metadata } from 'next';

import PageContainer from '@/components/layout/page-container';
import { BackupCard } from '@/features/backup/components/backup-card';

export const metadata: Metadata = { title: 'Backups' };

export default function Page() {
  return (
    <PageContainer pageTitle='Backups' pageDescription='Save your CVs in a file, or restore them.'>
      <div className='max-w-3xl'>
        <BackupCard />
      </div>
    </PageContainer>
  );
}
