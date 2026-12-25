import { CATALOG_MODERATION } from '@/features/catalog/lib/catalog-permissions';
import { HOME_PATH } from '@/lib/auth/constants';
import { NavGroup, NavItem } from '@/types';

export const SKILLS_PATH = `${HOME_PATH}?edit=skills`;

export const cvNavItem: NavItem = {
  title: 'My CV',
  url: HOME_PATH,
  icon: 'cv',
  shortcut: ['g', 'v']
};

export const navGroups: NavGroup[] = [
  {
    label: 'Exports',
    items: [
      { title: 'PDF', url: '/dashboard/export?format=pdf', icon: 'fileTypePdf' },
      { title: 'Word', url: '/dashboard/export?format=word', icon: 'fileTypeDoc' },
      { title: 'Markdown', url: '/dashboard/export?format=markdown', icon: 'fileTypeMd' }
    ]
  }
];

export const headerNavItems: NavItem[] = [
  {
    title: 'Export CV',
    url: '/dashboard/export',
    icon: 'fileTypePdf',
    shortcut: ['g', 'o'],
    primary: true
  }
];

export const ADMIN_USERS_PATH = '/dashboard/admin/users';
export const ADMIN_AUDIT_PATH = '/dashboard/admin/audit';
export const ADMIN_CATALOG_PATH = '/dashboard/admin/catalog';
export const ADMIN_ROLES_PATH = '/dashboard/admin/roles';

export const adminNavGroups: NavGroup[] = [
  {
    label: 'Access',
    items: [
      {
        title: 'Users',
        url: ADMIN_USERS_PATH,
        icon: 'teams',
        shortcut: ['g', 'u'],
        permissions: ['user:list_read']
      },
      {
        title: 'Roles',
        url: ADMIN_ROLES_PATH,
        icon: 'lock',
        shortcut: ['g', 'r'],
        permissions: ['role:read']
      }
    ]
  },
  {
    label: 'Content',
    items: [
      {
        title: 'Catalog',
        url: ADMIN_CATALOG_PATH,
        icon: 'kanban',
        shortcut: ['g', 'm'],
        permissions: CATALOG_MODERATION
      }
    ]
  },
  {
    label: 'System',
    items: [
      {
        title: 'Audit log',
        url: ADMIN_AUDIT_PATH,
        icon: 'clock',
        shortcut: ['g', 'a'],
        permissions: ['audit:read']
      }
    ]
  }
];

export const PROFILES_PATH = '/dashboard/profiles';

export const accountNavItems: NavItem[] = [
  { title: 'Settings', url: '/dashboard/settings', icon: 'settings', shortcut: ['g', ','] }
];
