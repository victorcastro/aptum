import type { CVRead } from '@/lib/api/generated/models';

export function fullName(cv: Pick<CVRead, 'first_name' | 'last_name'>): string {
  return [cv.first_name, cv.last_name].filter(Boolean).join(' ');
}
