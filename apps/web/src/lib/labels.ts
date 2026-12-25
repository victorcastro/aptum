import {
  type EmploymentType,
  type ExperienceArea,
  type WorkAuthorization,
  type WorkMode,
  type WorkPreference
} from '@/lib/api/generated/models';

export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  full_time: 'Full-time',
  part_time: 'Part-time',
  contract: 'Contract',
  freelance: 'Freelance',
  self_employed: 'Self-employed',
  internship: 'Internship',
  apprenticeship: 'Apprenticeship',
  temporary: 'Temporary'
};

export const WORK_MODE_LABELS: Record<WorkMode, string> = {
  remote: 'Remote',
  onsite: 'On-site',
  hybrid: 'Hybrid'
};

export const WORK_PREFERENCE_LABELS: Record<WorkPreference, string> = {
  remote: 'Remote',
  hybrid: 'Hybrid',
  onsite: 'On-site',
  relocation: 'Relocation'
};

export const WORK_AUTHORIZATION_LABELS: Record<WorkAuthorization, string> = {
  authorized: 'Authorized to work',
  requires_sponsorship: 'Requires visa sponsorship'
};

export const EXPERIENCE_AREA_LABELS: Record<ExperienceArea, string> = {
  backend: 'Backend',
  frontend_web: 'Frontend web',
  frontend_mobile: 'Frontend mobile',
  fullstack: 'Fullstack',
  ai: 'AI',
  other: 'Other'
};

export function toOptions<TValue extends string>(labels: Record<TValue, string>) {
  return (Object.entries(labels) as Array<[TValue, string]>).map(([value, label]) => ({
    value,
    label
  }));
}
