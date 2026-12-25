import type { ProfileRead } from '@/lib/api/generated/models';

export function fullName(profile: Pick<ProfileRead, 'first_name' | 'last_name'>): string {
  return [profile.first_name, profile.last_name].filter(Boolean).join(' ');
}

export function locationLabel(parts: Array<string | null | undefined>, fallback = ''): string {
  const label = parts.filter(Boolean).join(', ');
  return label || fallback;
}
