import type {
  TextImprovementAnswers,
  TextImprovementCreate,
  TextImprovementQuestion,
  TextKind,
  TextLanguage
} from '@/lib/api/generated/models';

export const MAX_DESCRIPTION_LENGTH = 4000;
export const MAX_CURRENT_TEXT_LENGTH = 6000;
export const MAX_ITEMS = 15;
export const MAX_ITEM_LENGTH = 300;
export const MAX_CONTEXT_LENGTH = 255;
export const MAX_ANSWER_LENGTH = 300;

export interface WritingSource {
  current: readonly string[];
  role?: string | null;
  organization?: string | null;
}

export interface QuestionAnswer {
  text: string;
  isUnknown: boolean;
}

export type QuestionAnswers = Record<string, QuestionAnswer>;

export const NO_ANSWER: QuestionAnswer = { text: '', isUnknown: false };

const filled = (texts: readonly string[]) => texts.map((text) => text.trim()).filter(Boolean);

const cut = (text: string, max: number) => Array.from(text).slice(0, max).join('');

export function joinedText(current: readonly string[]): string {
  return filled(current).join('\n');
}

export function suggestedLanguage(): TextLanguage {
  return navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en';
}

export function descriptionError(
  description: string,
  current: readonly string[]
): string | undefined {
  const { length } = description.trim();
  if (length > MAX_DESCRIPTION_LENGTH) {
    return `Use at most ${MAX_DESCRIPTION_LENGTH} characters. You have ${length}.`;
  }
  if (length > 0) return undefined;
  const currentLength = joinedText(current).length;
  if (currentLength === 0) return 'Write a few words about what you did.';
  if (currentLength > MAX_DESCRIPTION_LENGTH) {
    return 'Your current text is very long. Write here what matters most in it.';
  }
  return undefined;
}

export function improvementRequest(
  kind: TextKind,
  language: TextLanguage,
  description: string,
  source: WritingSource
): TextImprovementCreate {
  const items = filled(source.current);
  const current = joinedText(items);
  const written = description.trim();
  const request = {
    kind,
    language,
    description: written || current,
    role: cut(source.role?.trim() ?? '', MAX_CONTEXT_LENGTH) || null,
    organization: cut(source.organization?.trim() ?? '', MAX_CONTEXT_LENGTH) || null
  };
  if (!written || !current) return request;
  const fitsAsItems =
    items.length <= MAX_ITEMS && items.every((item) => item.length <= MAX_ITEM_LENGTH);
  if (kind === 'responsibilities' && fitsAsItems) return { ...request, current_items: items };
  return { ...request, current_text: cut(current, MAX_CURRENT_TEXT_LENGTH) };
}

function answerOf(answers: QuestionAnswers, questionId: string): string | null {
  const { text, isUnknown } = answers[questionId] ?? NO_ANSWER;
  return isUnknown ? null : text.trim() || null;
}

export function answersRequest(
  questions: readonly TextImprovementQuestion[],
  answers: QuestionAnswers
): TextImprovementAnswers {
  return {
    answers: questions.map(({ id }) => ({ question_id: id, answer: answerOf(answers, id) }))
  };
}

export function descriptionWithAnswers(
  description: string,
  questions: readonly TextImprovementQuestion[],
  answers: QuestionAnswers
): string {
  const answered = questions.flatMap(({ id, text }) => {
    const answer = answerOf(answers, id);
    return answer ? [`${text} ${answer}`] : [];
  });
  return [description.trim(), ...answered].filter(Boolean).join('\n');
}
