import {
  COMPANY_MODERATION,
  DEGREE_MODERATION,
  INDUSTRY_MODERATION,
  SKILL_MODERATION
} from '@/features/catalog/lib/catalog-permissions';
import { HOME_PATH } from '@/lib/auth/constants';
import { NavGroup, NavItem } from '@/types';

export const SKILLS_PATH = `${HOME_PATH}?edit=skills`;

export const cvNavItem: NavItem = {
  title: 'My CV',
  url: HOME_PATH,
  icon: 'cv',
  shortcut: ['g', 'v']
};

export const ADMIN_USERS_PATH = '/dashboard/admin/users';
export const ADMIN_AUDIT_PATH = '/dashboard/admin/audit';
export const ADMIN_CATALOG_PATH = '/dashboard/admin/catalog';
export const ADMIN_ROLES_PATH = '/dashboard/admin/roles';
export const ADMIN_SYSTEM_PATH = '/dashboard/admin/system';

export const adminNavGroups: NavGroup[] = [
  {
    label: 'Content',
    items: [
      {
        title: 'Companies',
        url: `${ADMIN_CATALOG_PATH}?tab=companies`,
        icon: 'company',
        shortcut: ['g', 'm'],
        permissions: COMPANY_MODERATION
      },
      {
        title: 'Skills',
        url: `${ADMIN_CATALOG_PATH}?tab=skills`,
        icon: 'skills',
        permissions: SKILL_MODERATION
      },
      {
        title: 'Industries',
        url: `${ADMIN_CATALOG_PATH}?tab=industries`,
        icon: 'experience',
        permissions: INDUSTRY_MODERATION
      },
      {
        title: 'Degrees',
        url: `${ADMIN_CATALOG_PATH}?tab=degrees`,
        icon: 'education',
        permissions: DEGREE_MODERATION
      }
    ]
  },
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
    label: 'System',
    items: [
      {
        title: 'Audit log',
        url: ADMIN_AUDIT_PATH,
        icon: 'clock',
        shortcut: ['g', 'a'],
        permissions: ['audit:read']
      },
      {
        title: 'System info',
        url: ADMIN_SYSTEM_PATH,
        icon: 'server',
        shortcut: ['g', 'i'],
        permissions: ['system:read']
      }
    ]
  }
];

export const CVS_PATH = '/dashboard/cvs';

export const aiAssistantNavItem: NavItem = {
  title: 'AI Assistant',
  url: '/dashboard/ai-assistant',
  icon: 'sparkles',
  shortcut: ['g', ',']
};

export const backupsNavItem: NavItem = {
  title: 'Backups',
  url: '/dashboard/backups',
  icon: 'download'
};

export const settingsNavItems: NavItem[] = [aiAssistantNavItem, backupsNavItem];

export const accountNavItems: NavItem[] = [
  { title: 'Account', url: '/dashboard/account', icon: 'account' }
];
