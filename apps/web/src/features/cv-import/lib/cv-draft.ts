import type { CVImportRead, ImportItemSection, ImportQuestion } from '@/lib/api/generated/models';
import { formatMonth } from '@/lib/month';

export type DraftAnswers = Record<string, string>;

export const DRAFT_SECTIONS: Array<{ section: ImportItemSection; label: string }> = [
  { section: 'header', label: 'Header and about' },
  { section: 'experience', label: 'Experience' },
  { section: 'education', label: 'Education' },
  { section: 'skills', label: 'Skills' },
  { section: 'languages', label: 'Languages' },
  { section: 'certifications', label: 'Certifications' },
  { section: 'projects', label: 'Projects' }
];

export function suggestedSelection(draft: CVImportRead): Set<string> {
  return new Set(draft.items.filter((item) => !item.replaces).map((item) => item.id));
}

export function questionsFor(draft: CVImportRead, itemId: string): ImportQuestion[] {
  return draft.questions.filter((question) => question.item_id === itemId);
}

export function unansweredFor(
  draft: CVImportRead,
  answers: DraftAnswers,
  itemId: string
): ImportQuestion | undefined {
  return questionsFor(draft, itemId).find((question) => !answers[question.id]?.trim());
}

function answerLabel(question: ImportQuestion, answer: string): string {
  const option = question.options.find(({ value }) => value === answer);
  if (option) return option.label;
  return question.kind === 'month' ? formatMonth(answer, answer) : answer;
}

export function answerLabels(draft: CVImportRead, answers: DraftAnswers, itemId: string): string[] {
  return questionsFor(draft, itemId).flatMap((question) => {
    const answer = answers[question.id]?.trim();
    return answer ? [answerLabel(question, answer)] : [];
  });
}

export function confirmation(
  draft: CVImportRead,
  answers: DraftAnswers,
  selected: ReadonlySet<string>
) {
  const itemIds = draft.items
    .filter((item) => selected.has(item.id) && !unansweredFor(draft, answers, item.id))
    .map((item) => item.id);
  const chosen = new Set(itemIds);
  return {
    item_ids: itemIds,
    answers: Object.fromEntries(
      draft.questions.flatMap((question) => {
        const answer = answers[question.id]?.trim();
        return answer && chosen.has(question.item_id) ? [[question.id, answer]] : [];
      })
    )
  };
}
