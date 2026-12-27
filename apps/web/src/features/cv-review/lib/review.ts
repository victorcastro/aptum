import { hashKey } from '@tanstack/react-query';

import type {
  AnalysisSection,
  CVRead,
  Fit,
  RequirementStatus,
  ReviewAnalysisRead,
  ReviewCategory,
  ReviewFinding,
  ReviewRead,
  ReviewSection,
  ScoreLevel
} from '@/lib/api/generated/models';

export const LEVEL_LABELS: Record<ScoreLevel, string> = {
  strong: 'Strong',
  good: 'Good',
  fair: 'Fair',
  needs_work: 'Needs work'
};

export const CATEGORY_LABELS: Record<ReviewCategory, string> = {
  evidence: 'What you have done',
  presentation: 'Introduction and contact',
  background: 'Studies, skills and languages',
  clarity: 'Dates and empty phrases'
};

export const SECTION_LABELS: Record<ReviewSection, string> = {
  header: 'Header',
  summary: 'About',
  experience: 'Experience',
  projects: 'Projects',
  education: 'Education',
  skills: 'Skills',
  languages: 'Languages',
  certifications: 'Certifications'
};

export const FIT_LABELS: Record<Fit, string> = { high: 'High', medium: 'Medium', low: 'Low' };

export const REQUIREMENT_LABELS: Record<RequirementStatus, string> = {
  shown: 'Shown',
  partial: 'Partly shown',
  missing: 'Not shown'
};

export const ANALYSIS_SECTION_LABELS: Record<AnalysisSection, string> = {
  presentation: 'your introduction',
  experience: 'your experience',
  projects: 'your projects',
  background: 'your studies, skills and languages'
};

export const FIRST_FINDINGS = 5;

function entryName(cv: CVRead, { section, entry_id: id }: ReviewFinding): string | undefined {
  const byId = (row: { id: number }) => row.id === id;
  switch (section) {
    case 'experience':
      return cv.experiences?.find(byId)?.position;
    case 'projects':
      return cv.projects?.find(byId)?.name;
    case 'education':
      return cv.educations?.find(byId)?.institution;
    case 'certifications':
      return cv.certifications?.find(byId)?.name;
    default:
      return undefined;
  }
}

export function findingPlace(cv: CVRead, finding: ReviewFinding): string {
  return [SECTION_LABELS[finding.section], entryName(cv, finding)].filter(Boolean).join(' · ');
}

const isRuleError = ({ severity, source }: ReviewFinding) =>
  severity === 'error' && source === 'rules';

export interface OrderedFindings {
  first: ReviewFinding[];
  others: ReviewFinding[];
}

export function orderedFindings(
  review: ReviewRead,
  analysis: ReviewAnalysisRead | undefined
): OrderedFindings {
  const { findings } = review;
  if (!analysis) {
    return { first: findings.slice(0, FIRST_FINDINGS), others: findings.slice(FIRST_FINDINGS) };
  }
  const all = new Map([...findings, ...analysis.findings].map((finding) => [finding.id, finding]));
  const prioritized = analysis.priorities.flatMap((id) => all.get(id) ?? []);
  const chosen = new Set(analysis.priorities);
  const rest = [...all.values()].filter(({ id }) => !chosen.has(id));
  return {
    first: [...rest.filter(isRuleError), ...prioritized],
    others: rest.filter((finding) => !isRuleError(finding))
  };
}

export function contentKey(cv: CVRead): string {
  const { id: _id, user_id: _user, name: _name, is_default: _default, ...content } = cv;
  return hashKey([content]);
}
