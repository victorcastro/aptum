'use client';
import Link from 'next/link';
import { Fragment } from 'react';

import { Icons } from '@/components/icons';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from '@/components/ui/breadcrumb';
import { buttonVariants } from '@/components/ui/button';
import { useBreadcrumbs } from '@/hooks/use-breadcrumbs';
import { cn } from '@/lib/utils';

export function Breadcrumbs() {
  const items = useBreadcrumbs();
  const page = items.at(-1);
  const parent = items.at(-2);
  if (!page) return null;

  return (
    <div className='flex min-w-0 items-center gap-1'>
      {parent && (
        <Link
          href={parent.link}
          aria-label={`Back to ${parent.title}`}
          className={cn(buttonVariants({ variant: 'ghost', size: 'icon-sm' }), 'md:hidden')}
        >
          <Icons.chevronLeft />
        </Link>
      )}
      <Breadcrumb className='min-w-0'>
        <BreadcrumbList className='flex-nowrap'>
          {items.slice(0, -1).map((item) => (
            <Fragment key={item.link}>
              <BreadcrumbItem className='hidden min-w-0 md:block'>
                <BreadcrumbLink
                  className='block max-w-56 truncate'
                  render={<Link href={item.link} aria-label={item.title} />}
                >
                  {item.title}
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator className='hidden md:block'>
                <Icons.slash />
              </BreadcrumbSeparator>
            </Fragment>
          ))}
          <BreadcrumbItem className='min-w-0'>
            <BreadcrumbPage className='block max-w-56 truncate'>{page.title}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    </div>
  );
}
