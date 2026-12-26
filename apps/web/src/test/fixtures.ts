import type { CurrentUserRead, ProfileRead, SkillCategoryRead } from '@/lib/api/generated/models';

export function cvId(number: number): string {
  return `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
}

export const profileFixture: ProfileRead = {
  id: cvId(1),
  user_id: 1,
  name: 'Main',
  is_default: true,
  first_name: 'Jane',
  last_name: 'Example',
  headline: 'Backend Engineer',
  summary: null,
  phone: null,
  contact_email: 'jane@example.com',
  based_in: 'CA',
  experiences: [],
  educations: [],
  languages: [],
  skills: [],
  certifications: [],
  projects: []
};

export const emptyProfileFixture: ProfileRead = {
  ...profileFixture,
  headline: null,
  contact_email: null,
  based_in: null
};

export const countriesFixture = [
  { code: 'CA', name: 'Canada' },
  { code: 'US', name: 'United States' }
];

export const languagesFixture = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Spanish' }
];

export const languageLevelsFixture = [
  { code: 'B2', name: 'Upper intermediate', description: 'Can interact fluently.' },
  { code: 'Native', name: 'Native', description: 'Mother tongue.' }
];

export const userFixture: CurrentUserRead = {
  id: 1,
  email: 'jane@example.com',
  is_active: true,
  role: 'user',
  permissions: [],
  must_change_password: false
};

export const moderatorFixture: CurrentUserRead = {
  ...userFixture,
  id: 2,
  email: 'mod@example.com',
  role: 'moderator',
  permissions: [
    'company:update_any',
    'company:delete',
    'skill:update_any',
    'industry:manage',
    'degree:manage',
    'user:list_read',
    'role:read'
  ]
};

export const adminFixture: CurrentUserRead = {
  ...userFixture,
  id: 3,
  email: 'admin@example.com',
  role: 'admin',
  permissions: [
    ...moderatorFixture.permissions,
    'company:merge',
    'user:manage_roles',
    'user:deactivate',
    'user:create',
    'user:reset_password',
    'audit:read',
    'system:read',
    'role:manage',
    'profile:manage_multiple'
  ]
};

export const skillCategoriesFixture: SkillCategoryRead[] = [
  { id: 1, name: 'LLMs & AI', position: 1 },
  { id: 2, name: 'Backend', position: 2 },
  { id: 3, name: 'Mobile', position: 3 }
];

export const categoryRef = (id: number) => {
  const { name } = skillCategoriesFixture.find((category) => category.id === id)!;
  return { id, name };
};
