import type { ExperienceRead } from '@/lib/api/generated/models';
import { parseMonth } from '@/lib/month';

export function visibleRows<TRow extends { is_active?: boolean }>(
  rows: readonly TRow[] | undefined
): TRow[] {
  return (rows ?? []).filter((row) => row.is_active !== false);
}

export function sortExperiences(experiences: readonly ExperienceRead[]): ExperienceRead[] {
  return experiences.toSorted((a, b) => {
    if (a.is_current !== b.is_current) return a.is_current ? -1 : 1;
    return b.start_date.localeCompare(a.start_date);
  });
}

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

export function durationLabel(
  start: string | null | undefined,
  end: string | null | undefined,
  now: Date
): string | null {
  const from = parseMonth(start);
  if (!from) return null;
  const to = end ? parseMonth(end) : { year: now.getFullYear(), month: now.getMonth() + 1 };
  if (!to) return null;
  const months = (to.year - from.year) * 12 + (to.month - from.month) + 1;
  if (months < 1) return null;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return [years > 0 ? plural(years, 'yr') : null, rest > 0 ? plural(rest, 'mo') : null]
    .filter(Boolean)
    .join(' ');
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('');
}
