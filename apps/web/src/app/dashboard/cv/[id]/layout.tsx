import { notFound } from 'next/navigation';

import { CvAddressGuard } from '@/features/profiles/components/cv-address-guard';
import { parseCvId } from '@/lib/profile/paths';

export default async function CvLayout({
  children,
  params
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const id = parseCvId((await params).id);
  if (id === null) notFound();
  return (
    <>
      <CvAddressGuard id={id} />
      {children}
    </>
  );
}
