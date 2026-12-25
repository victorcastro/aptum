import type {
  CertificationRead,
  EducationRead,
  ExperienceRead,
  LanguageRead,
  ProfileRead,
  ProfileSkillGroup,
  ProjectRead
} from '@/lib/api/generated/models';
import { formatMonth, parseMonth } from '@/lib/month';
import { toPlain } from '@/lib/richtext';
import { visibleRows } from './cv-profile';

export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export type DiagnosticSection =
  | 'profile'
  | 'experience'
  | 'education'
  | 'skills'
  | 'languages'
  | 'certifications'
  | 'projects';

export interface Diagnostic {
  id: string;
  section: DiagnosticSection;
  severity: DiagnosticSeverity;
  code: string;
  message: string;
  item?: string;
  entryIds?: number[];
}

export const SECTION_LABELS: Record<DiagnosticSection, string> = {
  profile: 'Profile',
  experience: 'Experience',
  education: 'Education',
  skills: 'Skills',
  languages: 'Languages',
  certifications: 'Certifications',
  projects: 'Projects'
};

export const SEVERITY_ORDER: DiagnosticSeverity[] = ['error', 'warning', 'info'];

const MIN_SUMMARY_LENGTH = 80;
const MIN_GAP_MONTHS = 6;
const EXPIRING_SOON_MONTHS = 3;

const KNOWN_LANGUAGE_LEVELS = new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'Native']);

function monthIndex(value: string | null | undefined): number | null {
  const parsed = parseMonth(value);
  return parsed ? parsed.year * 12 + parsed.month : null;
}

function currentMonthIndex(now: Date): number {
  return now.getFullYear() * 12 + now.getMonth() + 1;
}

function monthsLabel(months: number): string {
  return `${months} month${months === 1 ? '' : 's'}`;
}

function collector() {
  const items: Diagnostic[] = [];
  return {
    items,
    add(
      section: DiagnosticSection,
      severity: DiagnosticSeverity,
      code: string,
      message: string,
      item?: string,
      entry?: number | number[]
    ) {
      const entryIds = entry == null ? undefined : [entry].flat();
      items.push({
        id: [section, code, entryIds?.join('-') ?? item ?? ''].join(':'),
        section,
        severity,
        code,
        message,
        item,
        entryIds
      });
    }
  };
}

type Collector = ReturnType<typeof collector>;

function experienceName(experience: ExperienceRead): string {
  return `${experience.position} at ${experience.client?.name ?? experience.employer.name}`;
}

interface ExperienceSpan {
  experience: ExperienceRead;
  start: number;
  end: number;
}

function experienceSpans(experiences: ExperienceRead[], now: Date): ExperienceSpan[] {
  const spans: ExperienceSpan[] = [];
  for (const experience of experiences) {
    const start = monthIndex(experience.start_date);
    if (start == null) continue;
    const end = experience.is_current ? currentMonthIndex(now) : monthIndex(experience.end_date);
    if (end == null || end < start) continue;
    spans.push({ experience, start, end });
  }
  return spans.toSorted((a, b) => a.start - b.start || a.end - b.end);
}

function diagnoseExperiences(experiences: ExperienceRead[], now: Date, out: Collector) {
  const today = currentMonthIndex(now);

  if (experiences.length === 0) {
    out.add(
      'experience',
      'warning',
      'empty',
      'No experience listed. Recruiters expect at least one role.'
    );
    return;
  }

  for (const experience of experiences) {
    const name = experienceName(experience);
    const key = experience.id;
    const start = monthIndex(experience.start_date);
    const end = monthIndex(experience.end_date);

    if (start == null) {
      out.add(
        'experience',
        'error',
        'invalid-start',
        'Start date is missing or invalid.',
        name,
        key
      );
    } else if (start > today) {
      out.add(
        'experience',
        'error',
        'future-start',
        `Starts in the future (${formatMonth(experience.start_date)}).`,
        name,
        key
      );
    }

    if (experience.is_current && experience.end_date) {
      out.add(
        'experience',
        'error',
        'current-with-end',
        'Marked as current but has an end date.',
        name,
        key
      );
    }
    if (!experience.is_current && !experience.end_date) {
      out.add(
        'experience',
        'error',
        'ended-without-end',
        'Not current but has no end date.',
        name,
        key
      );
    }
    if (!experience.is_current && end != null && start != null && end < start) {
      out.add(
        'experience',
        'error',
        'end-before-start',
        `Ends (${formatMonth(experience.end_date)}) before it starts (${formatMonth(experience.start_date)}).`,
        name,
        key
      );
    }
    if (!experience.is_current && end != null && end > today) {
      out.add(
        'experience',
        'warning',
        'future-end',
        `End date is in the future (${formatMonth(experience.end_date)}).`,
        name,
        key
      );
    }

    if ((experience.skills ?? []).length === 0) {
      out.add('experience', 'warning', 'no-skills', 'No skills or technologies linked.', name, key);
    }
    const hasFunctions = (experience.functions ?? []).length > 0;
    if (!experience.description?.trim() && !hasFunctions) {
      out.add(
        'experience',
        'warning',
        'no-details',
        'No description or responsibilities.',
        name,
        key
      );
    } else if (!hasFunctions) {
      out.add(
        'experience',
        'info',
        'no-functions',
        'No responsibilities or achievements listed.',
        name,
        key
      );
    }
    if (!experience.employment_type) {
      out.add('experience', 'info', 'no-employment-type', 'Employment type is missing.', name, key);
    }
    if (!experience.work_mode) {
      out.add(
        'experience',
        'info',
        'no-work-mode',
        'Work mode (remote, hybrid, onsite) is missing.',
        name,
        key
      );
    }
    if (
      !experience.location_city &&
      !experience.location_country_code &&
      experience.work_mode !== 'remote'
    ) {
      out.add('experience', 'info', 'no-location', 'Location is missing.', name, key);
    }
  }

  const spans = experienceSpans(experiences, now);

  for (let i = 0; i < spans.length; i += 1) {
    for (let j = i + 1; j < spans.length; j += 1) {
      const a = spans[i];
      const b = spans[j];
      if (b.start >= a.end) break;
      const months = Math.min(a.end, b.end) - b.start;
      out.add(
        'experience',
        'warning',
        'overlap',
        `Overlaps ${monthsLabel(months)} with ${experienceName(b.experience)} (${formatMonth(b.experience.start_date)} – ${b.experience.is_current ? 'Present' : formatMonth(b.experience.end_date)}).`,
        experienceName(a.experience),
        [a.experience.id, b.experience.id]
      );
    }
  }

  let reach = spans[0]?.end ?? 0;
  for (let i = 1; i < spans.length; i += 1) {
    const span = spans[i];
    const gap = span.start - reach - 1;
    if (gap >= MIN_GAP_MONTHS) {
      out.add(
        'experience',
        'info',
        'gap',
        `${monthsLabel(gap)} gap before this role (previous role ends ${formatMonth(monthLabel(reach))}).`,
        experienceName(span.experience),
        span.experience.id
      );
    }
    reach = Math.max(reach, span.end);
  }
}

function monthLabel(index: number): string {
  const year = Math.floor((index - 1) / 12);
  const month = ((index - 1) % 12) + 1;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

function diagnoseEducations(educations: EducationRead[], now: Date, out: Collector) {
  if (educations.length === 0) {
    out.add('education', 'info', 'empty', 'No education listed.');
    return;
  }
  for (const education of educations) {
    const name = `${education.degree?.name || 'Untitled'} at ${education.institution || 'unknown institution'}`;
    const key = education.id;

    if (!education.institution?.trim()) {
      out.add('education', 'error', 'no-institution', 'Institution is missing.', name, key);
    }
    if (!education.degree?.name?.trim()) {
      out.add('education', 'error', 'no-degree', 'Degree is missing.', name, key);
    }
    if (!education.field_of_study?.trim()) {
      out.add('education', 'info', 'no-field', 'Field of study is missing.', name, key);
    }

    if (education.start_year == null && education.end_year == null) {
      out.add('education', 'warning', 'no-dates', 'No dates at all.', name, key);
    }
    if (
      education.start_year != null &&
      education.end_year != null &&
      education.end_year < education.start_year
    ) {
      out.add(
        'education',
        'error',
        'year-end-before-start',
        `End year ${education.end_year} is before start year ${education.start_year}.`,
        name,
        key
      );
    }
    if (education.start_year != null && education.start_year > now.getFullYear()) {
      out.add('education', 'warning', 'future-start', 'Start date is in the future.', name, key);
    }
    if (education.end_year != null && education.end_year > now.getFullYear()) {
      out.add(
        'education',
        'info',
        'expected-graduation',
        'Ends in the future; it will read as expected graduation.',
        name,
        key
      );
    }
    if (education.end_year != null && education.start_year == null) {
      out.add('education', 'info', 'no-start', 'Start date is missing.', name, key);
    }
  }
}

function diagnoseSkills(
  groups: ProfileSkillGroup[],
  experiences: ExperienceRead[],
  out: Collector
) {
  const profileSkills = groups.flatMap((group) => group.skills);
  if (profileSkills.length === 0) {
    out.add('skills', 'warning', 'empty', 'No skills listed. ATS filters match on skills.');
    return;
  }

  const seen = new Map<number, ProfileSkillGroup['skills'][number]>();
  for (const skill of profileSkills) {
    if (seen.has(skill.skill_id)) {
      out.add('skills', 'warning', 'duplicate', 'Listed more than once.', skill.name, skill.id);
    }
    seen.set(skill.skill_id, skill);
  }

  const usedInExperience = new Map<number, string>();
  for (const experience of experiences) {
    for (const skill of experience.skills ?? []) usedInExperience.set(skill.id, skill.name);
  }
  for (const [id, name] of usedInExperience) {
    if (!seen.has(id)) {
      out.add(
        'skills',
        'warning',
        'used-not-listed',
        'Used in an experience but missing from your skills.',
        name
      );
    }
  }
  for (const [id, skill] of seen) {
    if (experiences.length > 0 && !usedInExperience.has(id)) {
      out.add(
        'skills',
        'info',
        'never-used',
        'Not linked to any experience, so nothing backs it up.',
        skill.name,
        skill.id
      );
    }
  }
}

function diagnoseLanguages(languages: LanguageRead[], out: Collector) {
  if (languages.length === 0) {
    out.add('languages', 'warning', 'empty', 'No languages listed.');
    return;
  }
  const seen = new Set<string>();
  for (const language of languages) {
    const name = language.language_name?.trim() || language.language_code || 'Unnamed language';
    const key = language.id;
    if (!language.language_name?.trim()) {
      out.add('languages', 'error', 'no-name', 'Language name is missing.', name, key);
    }
    if (!language.proficiency?.trim()) {
      out.add('languages', 'error', 'no-level', 'Proficiency level is missing.', name, key);
    } else if (!KNOWN_LANGUAGE_LEVELS.has(language.proficiency)) {
      out.add(
        'languages',
        'warning',
        'unknown-level',
        `Proficiency "${language.proficiency}" is not a known level.`,
        name,
        key
      );
    }
    if (seen.has(language.language_code)) {
      out.add('languages', 'warning', 'duplicate', 'Listed more than once.', name, key);
    }
    seen.add(language.language_code);
  }
  if (!languages.some((language) => language.proficiency === 'Native')) {
    out.add('languages', 'info', 'no-native', 'No native language marked.');
  }
}

function diagnoseCertifications(certifications: CertificationRead[], now: Date, out: Collector) {
  const today = currentMonthIndex(now);
  for (const certification of certifications) {
    const name = `${certification.name || 'Untitled'} · ${certification.issuing_organization || 'unknown issuer'}`;
    const key = certification.id;
    const issued = monthIndex(certification.issue_date);
    const expires = monthIndex(certification.expiration_date);

    if (!certification.issuing_organization?.trim()) {
      out.add(
        'certifications',
        'error',
        'no-issuer',
        'Issuing organization is missing.',
        name,
        key
      );
    }
    if (!certification.issue_date) {
      out.add('certifications', 'warning', 'no-issue-date', 'Issue date is missing.', name, key);
    }
    if (issued != null && issued > today) {
      out.add('certifications', 'error', 'future-issue', 'Issue date is in the future.', name, key);
    }
    if (issued != null && expires != null && expires < issued) {
      out.add(
        'certifications',
        'error',
        'expires-before-issue',
        'Expires before it was issued.',
        name,
        key
      );
    } else if (expires != null && expires < today) {
      out.add(
        'certifications',
        'warning',
        'expired',
        `Expired in ${formatMonth(certification.expiration_date)}.`,
        name,
        key
      );
    } else if (expires != null && expires - today <= EXPIRING_SOON_MONTHS) {
      out.add(
        'certifications',
        'info',
        'expiring-soon',
        `Expires soon (${formatMonth(certification.expiration_date)}).`,
        name,
        key
      );
    }
    if (!certification.credential_id && !certification.credential_url) {
      out.add(
        'certifications',
        'info',
        'unverifiable',
        'No credential ID or URL, so it cannot be verified.',
        name,
        key
      );
    } else if (certification.credential_url && !certification.show_credential_url) {
      out.add(
        'certifications',
        'info',
        'hidden-credential',
        'Credential link is set but hidden.',
        name,
        key
      );
    }
  }
}

function diagnoseProjects(projects: ProjectRead[], out: Collector) {
  for (const project of projects) {
    const name = project.name || 'Untitled project';
    const key = project.id;
    const start = monthIndex(project.start_date);
    const end = monthIndex(project.end_date);
    if (!project.description?.trim()) {
      out.add('projects', 'warning', 'no-description', 'No description.', name, key);
    }
    if (start != null && end != null && end < start) {
      out.add('projects', 'error', 'end-before-start', 'Ends before it starts.', name, key);
    }
    if (!project.start_date && project.end_date) {
      out.add(
        'projects',
        'warning',
        'end-without-start',
        'Has an end date but no start date.',
        name,
        key
      );
    }
    if (!project.url) {
      out.add('projects', 'info', 'no-url', 'No link to the project.', name, key);
    } else if (!project.show_url) {
      out.add('projects', 'info', 'hidden-url', 'Link is set but hidden.', name, key);
    }
  }
}

function diagnoseProfile(profile: ProfileRead, out: Collector) {
  if (!profile.first_name?.trim() || !profile.last_name?.trim()) {
    out.add('profile', 'error', 'no-name', 'First or last name is missing.');
  }
  if (!profile.headline?.trim()) {
    out.add('profile', 'warning', 'no-headline', 'No headline.');
  }
  if (!profile.summary?.trim()) {
    out.add('profile', 'warning', 'no-summary', 'No summary in About.');
  } else {
    const length = toPlain(profile.summary).trim().length;
    if (length < MIN_SUMMARY_LENGTH) {
      out.add(
        'profile',
        'info',
        'short-summary',
        `Summary is only ${length} characters; aim for ${MIN_SUMMARY_LENGTH} or more.`
      );
    }
  }
  if (!profile.contact_email && !profile.phone) {
    out.add('profile', 'error', 'no-contact', 'No email or phone, so nobody can reach you.');
  }
  if (!profile.based_in) {
    out.add('profile', 'info', 'no-location', 'Location is missing.');
  }
  const links = profile.links ?? [];
  if (links.length === 0) {
    out.add('profile', 'info', 'no-links', 'No LinkedIn, GitHub or portfolio link.');
  } else if (links.every((link) => link.visible === false)) {
    out.add('profile', 'info', 'links-hidden', 'All links are hidden from the CV.');
  }
}

export function diagnoseCv(
  profile: ProfileRead,
  skillGroups: ProfileSkillGroup[],
  now: Date
): Diagnostic[] {
  const out = collector();
  const experiences = visibleRows(profile.experiences);
  diagnoseProfile(profile, out);
  diagnoseExperiences(experiences, now, out);
  diagnoseEducations(visibleRows(profile.educations), now, out);
  diagnoseSkills(skillGroups, experiences, out);
  diagnoseLanguages(visibleRows(profile.languages), out);
  diagnoseCertifications(visibleRows(profile.certifications), now, out);
  diagnoseProjects(visibleRows(profile.projects), out);
  return out.items.toSorted(
    (a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity)
  );
}

export function countBySeverity(diagnostics: Diagnostic[]): Record<DiagnosticSeverity, number> {
  const counts: Record<DiagnosticSeverity, number> = {
    error: 0,
    warning: 0,
    info: 0
  };
  for (const diagnostic of diagnostics) counts[diagnostic.severity] += 1;
  return counts;
}

export function forSection(diagnostics: Diagnostic[], section: DiagnosticSection): Diagnostic[] {
  return diagnostics.filter((diagnostic) => diagnostic.section === section);
}
