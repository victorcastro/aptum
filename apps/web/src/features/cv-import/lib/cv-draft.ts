export type DraftSection =
  | 'profile'
  | 'experience'
  | 'education'
  | 'skills'
  | 'languages'
  | 'certifications'
  | 'projects';

export interface DraftItem {
  id: string;
  section: DraftSection;
  title: string;
  detail?: string;
  replaces?: string;
}

export interface DraftQuestion {
  id: string;
  itemId: string;
  text: string;
  reason: string;
  options?: string[];
}

export interface CvDraft {
  items: DraftItem[];
  questions: DraftQuestion[];
}

export type DraftAnswers = Record<string, string>;

export const DRAFT_SECTIONS: Array<{ section: DraftSection; label: string }> = [
  { section: 'profile', label: 'Header and about' },
  { section: 'experience', label: 'Experience' },
  { section: 'education', label: 'Education' },
  { section: 'skills', label: 'Skills' },
  { section: 'languages', label: 'Languages' },
  { section: 'certifications', label: 'Certifications' },
  { section: 'projects', label: 'Projects' }
];

export function suggestedSelection(draft: CvDraft): Set<string> {
  return new Set(draft.items.filter((item) => !item.replaces).map((item) => item.id));
}

export function answersFor(draft: CvDraft, answers: DraftAnswers, itemId: string): string[] {
  return draft.questions
    .filter((question) => question.itemId === itemId)
    .map((question) => answers[question.id]?.trim())
    .filter((answer): answer is string => Boolean(answer));
}

export function hasUnanswered(draft: CvDraft, answers: DraftAnswers, itemId: string): boolean {
  return draft.questions.some(
    (question) => question.itemId === itemId && !answers[question.id]?.trim()
  );
}
