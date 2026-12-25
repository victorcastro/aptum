'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { Icons } from '@/components/icons';
import { buttonVariants } from '@/components/ui/button';
import { headerNavItems } from '@/config/nav-config';
import { cn } from '@/lib/utils';

export function HeaderNav() {
  const pathname = usePathname();
  return (
    <nav aria-label='Quick links' className='flex items-center gap-2'>
      {headerNavItems.map((item) => {
        const Icon = item.icon ? Icons[item.icon] : Icons.logo;
        const isActive = pathname === item.url;
        return (
          <Link
            key={item.url}
            href={item.url}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              buttonVariants({ variant: item.primary ? 'default' : 'outline', size: 'sm' }),
              'h-8 rounded-full px-3',
              isActive && (item.primary ? 'ring-primary/40 ring-2' : 'border-primary text-primary')
            )}
          >
            <Icon />
            {item.title}
          </Link>
        );
      })}
    </nav>
  );
}
