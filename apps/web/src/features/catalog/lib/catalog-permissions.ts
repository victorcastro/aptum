import type { Permission } from '@/features/auth/lib/permissions';

export const COMPANY_MODERATION: readonly Permission[] = [
  'company:update_any',
  'company:merge',
  'company:delete'
];
export const SKILL_MODERATION: readonly Permission[] = ['skill:update_any'];
export const INDUSTRY_MODERATION: readonly Permission[] = ['industry:manage'];
export const DEGREE_MODERATION: readonly Permission[] = ['degree:manage'];

export const CATALOG_MODERATION: readonly Permission[] = [
  ...COMPANY_MODERATION,
  ...SKILL_MODERATION,
  ...INDUSTRY_MODERATION,
  ...DEGREE_MODERATION
];
