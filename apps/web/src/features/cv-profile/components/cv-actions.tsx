import Link from 'next/link';

import { Icons } from '@/components/icons';
import { Button, buttonVariants } from '@/components/ui/button';

interface CvActionsProps {
  exportHref: string;
  onImport?: () => void;
}

export function CvActions({ exportHref, onImport }: CvActionsProps) {
  return (
    <div className='flex flex-wrap justify-end gap-2'>
      {onImport && (
        <Button variant='outline' size='sm' onClick={onImport}>
          <Icons.upload />
          Import CV
        </Button>
      )}
      <Link href={exportHref} className={buttonVariants({ size: 'sm' })}>
        <Icons.download />
        Export CV
      </Link>
    </div>
  );
}
