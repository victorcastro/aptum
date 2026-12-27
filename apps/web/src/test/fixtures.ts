import type {
  CompanySummary,
  CurrentUserRead,
  CVRead,
  CVSummary,
  ExperienceRead,
  ReviewFinding,
  ReviewRead,
  SkillCategoryRead
} from '@/lib/api/generated/models';

export function cvId(number: number): string {
  return `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
}

export const cvFixture: CVRead = {
  id: cvId(1),
  user_id: 1,
  name: 'Main',
  is_default: true,
  first_name: 'Jane',
  last_name: 'Example',
  headline: 'Backend Engineer',
  target_role: null,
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

export const emptyCvFixture: CVRead = {
  ...cvFixture,
  headline: null,
  contact_email: null,
  based_in: null
};

export const cvSummary = (id: number, name: string, is_default = false): CVSummary => ({
  id: cvId(id),
  name,
  is_default,
  headline: null,
  created_at: '2026-12-22T12:00:00Z'
});

export const companySummary = (id: number, name: string): CompanySummary => ({
  id,
  name,
  industry: null,
  city: null,
  country_code: null,
  website: null,
  logo_url: null,
  is_consultancy: false
});

export const experienceRead = (overrides: Partial<ExperienceRead> = {}): ExperienceRead => ({
  id: 1,
  position: 'Shop assistant',
  employer: companySummary(1, 'Comercial Ejemplo'),
  client: null,
  employment_type: null,
  work_mode: null,
  location_city: null,
  location_country_code: null,
  start_date: '2020-01',
  end_date: null,
  is_current: true,
  is_active: true,
  description: null,
  ...overrides
});

export const reviewFixture: ReviewRead = {
  score: 72,
  level: 'good',
  categories: [
    { code: 'evidence', score: 60, weight: 40, findings_count: 0 },
    { code: 'presentation', score: 88, weight: 25, findings_count: 0 },
    { code: 'background', score: 75, weight: 20, findings_count: 0 },
    { code: 'clarity', score: 73, weight: 15, findings_count: 0 }
  ],
  findings: [],
  target_role: null,
  suggested_target_role: 'Backend Engineer',
  rules_version: '1'
};

export const findingFixture: ReviewFinding = {
  id: 'missing_summary',
  source: 'rules',
  code: 'missing_summary',
  severity: 'warning',
  category: 'presentation',
  section: 'summary',
  entry_id: null,
  field: 'summary',
  text_kind: 'summary',
  title: 'The summary is missing',
  detail: 'Write two or three sentences.',
  quote: null,
  affects_score: true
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
    'cv:manage_multiple'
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
