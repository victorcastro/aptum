'use client';

import { usePathname } from 'next/navigation';

import { DASHBOARD_PATH } from '@/lib/auth/constants';
import {
  PROFILES_PATH,
  accountNavItems,
  adminNavGroups,
  cvNavItem,
  headerNavItems,
  navGroups
} from '@/config/nav-config';

type BreadcrumbItem = {
  title: string;
  link: string;
};

const titlesByUrl = new Map([
  [PROFILES_PATH, 'My CVs'] as const,
  ...[
    cvNavItem,
    ...[...navGroups, ...adminNavGroups].flatMap((group) => group.items),
    ...headerNavItems,
    ...accountNavItems
  ].map((item) => [item.url, item.title] as const)
]);

export function useBreadcrumbs(): BreadcrumbItem[] {
  const pathname = usePathname();
  const segments = pathname.split('/').filter(Boolean);

  return segments.flatMap((segment, index) => {
    const link = `/${segments.slice(0, index + 1).join('/')}`;
    if (link === DASHBOARD_PATH) return [];
    return {
      title: titlesByUrl.get(link) ?? segment.charAt(0).toUpperCase() + segment.slice(1),
      link
    };
  });
}
