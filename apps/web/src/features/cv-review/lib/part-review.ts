import { hashKey } from '@tanstack/react-query';

import type {
  CVRead,
  ReviewAnalysisRead,
  ReviewFinding,
  ReviewSection
} from '@/lib/api/generated/models';
import { toPlain } from '@/lib/richtext';

export interface CvPart {
  section: ReviewSection;
  entryId?: number;
}

export type PartStatus = 'idle' | 'reviewing' | 'flagged' | 'changed';

export interface PartReview {
  status: PartStatus;
  findings: ReviewFinding[];
}

interface ReviewEvents {
  cv: CVRead;
  analysis: { cv: CVRead; result: Pick<ReviewAnalysisRead, 'findings'> } | undefined;
  isReviewing: boolean;
}

interface Row {
  id: number;
  is_active?: boolean;
}

const IDLE: PartReview = { status: 'idle', findings: [] };

function rowsOf(cv: CVRead, section: ReviewSection): readonly Row[] {
  switch (section) {
    case 'experience':
      return cv.experiences ?? [];
    case 'projects':
      return cv.projects ?? [];
    case 'education':
      return cv.educations ?? [];
    case 'skills':
      return cv.skills ?? [];
    case 'languages':
      return cv.languages ?? [];
    case 'certifications':
      return cv.certifications ?? [];
    case 'header':
    case 'summary':
      return [];
  }
}

function headerOf(cv: CVRead) {
  const { first_name, last_name, headline, contact_email, phone, based_in, links } = cv;
  return { first_name, last_name, headline, contact_email, phone, based_in, links };
}

function contentOf(cv: CVRead, { section, entry_id: id, field }: ReviewFinding): unknown {
  if (section === 'summary') return cv.summary;
  if (section !== 'header' && id === null) return rowsOf(cv, section);
  const content: object | undefined =
    section === 'header' ? headerOf(cv) : rowsOf(cv, section).find((row) => row.id === id);
  return content && field && field in content
    ? (content as Record<string, unknown>)[field]
    : content;
}

const withSingleSpaces = (text: string) => toPlain(text).replaceAll(/\s+/g, ' ').trim();

function includesText(content: unknown, text: string): boolean {
  if (typeof content === 'string') return withSingleSpaces(content).includes(text);
  if (content === null || typeof content !== 'object') return false;
  return Object.values(content).some((value) => includesText(value, text));
}

function isStillThere(finding: ReviewFinding, reviewed: CVRead, cv: CVRead): boolean {
  const content = contentOf(cv, finding);
  if (hashKey([content]) === hashKey([contentOf(reviewed, finding)])) return true;
  return finding.quote !== null && includesText(content, withSingleSpaces(finding.quote));
}

function isSentToAi(cv: CVRead, section: ReviewSection): boolean {
  if (section === 'header') return Boolean(cv.headline?.trim());
  if (section === 'summary') return Boolean(cv.summary?.trim());
  return rowsOf(cv, section).some((row) => row.is_active !== false);
}

export function partReview(
  { section, entryId }: CvPart,
  { cv, analysis, isReviewing }: ReviewEvents
): PartReview {
  if (isReviewing) {
    const isWholeSection = entryId === undefined;
    return isWholeSection && isSentToAi(cv, section) ? { status: 'reviewing', findings: [] } : IDLE;
  }
  if (!analysis) return IDLE;
  const isHidden =
    entryId !== undefined &&
    rowsOf(cv, section).find((row) => row.id === entryId)?.is_active === false;
  if (isHidden) return IDLE;
  const found = analysis.result.findings.filter(
    (finding) => finding.section === section && finding.entry_id === (entryId ?? null)
  );
  if (found.length === 0) return IDLE;
  const findings = found.filter((finding) => isStillThere(finding, analysis.cv, cv));
  return { status: findings.length > 0 ? 'flagged' : 'changed', findings };
}
