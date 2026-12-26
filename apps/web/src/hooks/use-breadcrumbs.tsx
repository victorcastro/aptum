'use client';

import { usePathname } from 'next/navigation';

import {
  PROFILES_PATH,
  accountNavItems,
  adminNavGroups,
  cvNavItem,
  preferenceNavItems
} from '@/config/nav-config';
import { useProfiles } from '@/features/profiles/hooks/use-profiles';
import { DASHBOARD_PATH } from '@/lib/auth/constants';
import { cvExportPath, cvIdFromPath, cvPath } from '@/lib/profile/paths';

type BreadcrumbItem = {
  title: string;
  link: string;
};

const titlesByUrl = new Map([
  [PROFILES_PATH, 'My CVs'] as const,
  ...[
    cvNavItem,
    ...adminNavGroups.flatMap((group) => group.items),
    ...accountNavItems,
    ...preferenceNavItems
  ].map((item) => [item.url, item.title] as const)
]);

export function useBreadcrumbs(): BreadcrumbItem[] {
  const pathname = usePathname();
  const { current, visible } = useProfiles();
  const cvId = cvIdFromPath(pathname);

  if (cvId !== null) {
    const name = current?.id === cvId ? current.name : cvNavItem.title;
    return [
      ...(visible ? [{ title: 'My CVs', link: PROFILES_PATH }] : []),
      { title: name, link: cvPath(cvId) },
      ...(pathname === cvExportPath(cvId) ? [{ title: 'Export', link: pathname }] : [])
    ];
  }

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
