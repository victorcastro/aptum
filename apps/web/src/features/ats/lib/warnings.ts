import type { CVWarningOut } from '@/lib/api/generated/models';

export const KNOWN_WARNING_CODES = [
  'missing_metric',
  'filler_phrase',
  'filler_removed',
  'duplicate_removed',
  'role_compressed',
  'trimmed_for_length',
  'over_page_limit',
  'years_corrected',
  'years_unsupported',
  'missing_summary',
  'duplicate_education',
  'fidelity_removed',
  'fidelity_restored'
] as const;

export type KnownWarningCode = (typeof KNOWN_WARNING_CODES)[number];

export const WARNING_LABELS: Record<KnownWarningCode, { title: string; hint: string }> = {
  missing_metric: {
    title: 'Bullets without a metric',
    hint: 'A number makes an achievement concrete: users, requests, time or money saved, or a % improvement.'
  },
  filler_phrase: {
    title: 'Filler phrases',
    hint: 'Phrases that take space without saying what you did.'
  },
  filler_removed: {
    title: 'Filler removed',
    hint: 'Removed from this CV. Your saved CV is unchanged.'
  },
  duplicate_removed: {
    title: 'Duplicates removed',
    hint: 'Repeated text printed only once. Your saved CV is unchanged.'
  },
  role_compressed: {
    title: 'Older roles shortened',
    hint: 'Older positions print fewer bullets so recent work gets the space.'
  },
  trimmed_for_length: {
    title: 'Trimmed to fit',
    hint: 'Content left out to keep the CV within 2 pages.'
  },
  over_page_limit: {
    title: 'Over the page limit',
    hint: 'The CV is still longer than 2 pages. Shorten or deactivate some entries.'
  },
  years_corrected: {
    title: 'Years of experience corrected',
    hint: 'A number of years in your text did not match your dates and was replaced.'
  },
  years_unsupported: {
    title: 'Years of experience not supported',
    hint: 'A claim about years of experience that your dates do not back up.'
  },
  missing_summary: {
    title: 'No summary',
    hint: 'A short summary at the top helps recruiters and ATS filters.'
  },
  duplicate_education: {
    title: 'Possible duplicate education',
    hint: 'Two entries look like the same studies. Merge or deactivate one.'
  },
  fidelity_removed: {
    title: 'Unverified facts removed',
    hint: 'Text that your saved CV does not back up was left out.'
  },
  fidelity_restored: {
    title: 'Facts restored from your saved CV',
    hint: 'A changed fact was put back as your saved CV states it.'
  }
};

export function isKnownWarningCode(code: string): code is KnownWarningCode {
  return (KNOWN_WARNING_CODES as readonly string[]).includes(code);
}

export interface WarningGroup {
  code: string;
  label: { title: string; hint: string } | null;
  warnings: CVWarningOut[];
}

export function groupWarnings(warnings: readonly CVWarningOut[]): WarningGroup[] {
  const groups = new Map<string, WarningGroup>();
  for (const warning of warnings) {
    const group = groups.get(warning.code);
    if (group) group.warnings.push(warning);
    else
      groups.set(warning.code, {
        code: warning.code,
        label: isKnownWarningCode(warning.code) ? WARNING_LABELS[warning.code] : null,
        warnings: [warning]
      });
  }
  return [...groups.values()];
}

export function warningLink(
  warning: Pick<CVWarningOut, 'section' | 'item'>
): { href: string; label: string } | null {
  switch (warning.section) {
    case 'experience':
    case 'education':
    case 'projects':
      return { href: '/dashboard/cv', label: 'Edit in your CV' };
    case 'summary':
      return { href: '/dashboard/cv', label: 'Edit your summary' };
    default:
      return null;
  }
}
