import type { FormFocus } from '@/components/section/form-focus';
import {
  FindingField,
  type CVRead,
  type LinkKind,
  type ReviewFinding,
  type ReviewSection
} from '@/lib/api/generated/models';
import { visibleRows } from './cv-entries';

const LISTS = {
  experience: 'experiences',
  projects: 'projects',
  education: 'educations',
  certifications: 'certifications',
  languages: 'languages'
} as const;

export type ListSection = keyof typeof LISTS;

export interface EntryForm {
  section: ReviewSection;
  entryId?: number;
  focus?: FormFocus;
}

export type FindingTarget = { form: EntryForm } | { section: ListSection };

export const isListSection = (section: ReviewSection): section is ListSection => section in LISTS;

function entriesOf(
  cv: CVRead,
  section: ListSection
): ReadonlyArray<{ id: number; is_active?: boolean }> {
  return cv[LISTS[section]] ?? [];
}

const FORM_FIELDS: Record<ReviewSection, Partial<Record<FindingField, string>>> = {
  header: { headline: 'headline', contact: 'contact_email', location: 'based_in' },
  summary: { summary: 'summary' },
  experience: {
    position: 'position',
    description: 'description',
    functions: 'functions',
    skills: 'skill_ids',
    start_date: 'start_date',
    end_date: 'end_date',
    work_mode: 'work_mode',
    location: 'location_city'
  },
  projects: {
    name: 'name',
    description: 'description',
    start_date: 'start_date',
    end_date: 'end_date'
  },
  education: {
    name: 'degree_id',
    institution: 'institution',
    field_of_study: 'field_of_study'
  },
  skills: {},
  languages: { languages: 'proficiency' },
  certifications: {
    name: 'name',
    institution: 'issuing_organization',
    issue_date: 'issue_date',
    expiration_date: 'expiration_date'
  }
};

const LINK_FIELDS: Record<LinkKind, string> = {
  linkedin: 'linkedin_url',
  portfolio: 'portfolio_url',
  github: 'github_url',
  other: 'other_links'
};

function formField(cv: CVRead, { section, field, entry_id: id }: ReviewFinding) {
  if (section === 'header' && field === FindingField.name) {
    return cv.first_name?.trim() ? 'last_name' : 'first_name';
  }
  if (section === 'header' && field === FindingField.links) {
    const saved = cv.links?.find(({ kind }) => kind !== 'other') ?? cv.links?.[0];
    return LINK_FIELDS[saved?.kind ?? 'linkedin'];
  }
  if (section === 'education' && field === FindingField.years) {
    const education = cv.educations?.find((row) => row.id === id);
    return education?.start_year == null ? 'end_year' : 'start_year';
  }
  if (section === 'summary') return 'summary';
  return field ? FORM_FIELDS[section][field] : undefined;
}

export function findingTarget(cv: CVRead, finding: ReviewFinding): FindingTarget | null {
  const { section, entry_id: id, quote, text_kind: textKind } = finding;
  const field = formField(cv, finding);
  const focus = field ? { field, text: quote, textKind } : undefined;
  if (!isListSection(section)) return { form: { section, focus } };

  if (id !== null) {
    const exists = entriesOf(cv, section).some((entry) => entry.id === id);
    return exists ? { form: { section, entryId: id, focus } } : null;
  }
  return visibleRows(entriesOf(cv, section)).length > 0 ? { section } : { form: { section } };
}
