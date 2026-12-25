'use client';

import { adminNavGroups } from '@/config/nav-config';
import { usePermissions } from '@/features/auth/hooks/use-current-user';
import type { NavGroup, NavItem } from '@/types';

export function useAdminNavGroups(): NavGroup[] {
  const { canAny } = usePermissions();
  return adminNavGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.permissions || canAny(item.permissions))
    }))
    .filter((group) => group.items.length > 0);
}

export function useAdminNavItems(): NavItem[] {
  return useAdminNavGroups().flatMap((group) => group.items);
}
