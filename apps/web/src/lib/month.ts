export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
] as const;

export function parseMonth(
  value: string | null | undefined
): { year: number; month: number } | null {
  if (!value || !MONTH_PATTERN.test(value)) return null;
  const [year, month] = value.split('-').map(Number);
  return { year, month };
}

export function toMonthValue(year: number, month: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

export function formatMonth(value: string | null | undefined, fallback = '—'): string {
  const parsed = parseMonth(value);
  return parsed ? `${MONTH_NAMES[parsed.month - 1]} ${parsed.year}` : fallback;
}

export function formatMonthRange(
  start: string | null | undefined,
  end: string | null | undefined,
  openLabel = 'Present'
): string {
  if (!start && !end) return '—';
  return `${formatMonth(start, '?')} – ${end ? formatMonth(end) : openLabel}`;
}

export function formatYearRange(
  start: number | null | undefined,
  end: number | null | undefined,
  openLabel = '?'
): string {
  if (start == null && end == null) return '—';
  return `${start ?? '?'} – ${end ?? openLabel}`;
}
