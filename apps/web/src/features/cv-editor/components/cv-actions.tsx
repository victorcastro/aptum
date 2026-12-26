import Link from 'next/link';

import { Icons } from '@/components/icons';
import { buttonVariants } from '@/components/ui/button';

export function CvActions({ exportHref }: { exportHref: string }) {
  return (
    <div className='flex flex-wrap justify-end gap-2'>
      <Link href={exportHref} className={buttonVariants({ size: 'lg' })}>
        <Icons.download />
        Export CV
      </Link>
    </div>
  );
}
