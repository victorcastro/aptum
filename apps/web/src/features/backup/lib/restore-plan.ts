import type { BackupCVPreview, CVSummary, RestoreChoice } from '@/lib/api/generated/models';
import { MAX_CVS } from '@/lib/cvs/constants';

export type Target = string;

export function replacesCv(target: Target): boolean {
  return target !== 'add' && target !== 'skip';
}

export interface Choice {
  target: Target;
  name: string;
}

export function suggestedChoice(preview: BackupCVPreview): Choice {
  const target =
    preview.suggested_action === 'replace' && preview.suggested_cv_id !== null
      ? preview.suggested_cv_id
      : preview.suggested_action === 'add'
        ? 'add'
        : 'skip';
  return { target, name: preview.suggested_name };
}

export function retarget(preview: BackupCVPreview, target: Target): Choice {
  return { target, name: replacesCv(target) ? preview.name : preview.suggested_name };
}

export function finalCount(choices: Choice[], cvs: CVSummary[]): number {
  return cvs.length + choices.filter((choice) => choice.target === 'add').length;
}

function comparable(name: string): string {
  return name.normalize('NFKD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function choiceErrors(choices: Choice[], cvs: CVSummary[]): Array<string | undefined> {
  const targets = choices.map((choice) => choice.target);
  const kept = cvs.filter((cv) => !targets.includes(cv.id));
  return choices.map((choice, index) => {
    if (choice.target === 'skip') return undefined;
    if (replacesCv(choice.target) && targets.indexOf(choice.target) !== index) {
      return 'Another CV of the backup already replaces this one';
    }
    const name = comparable(choice.name);
    if (!name) return 'Enter a name';
    const repeated =
      kept.some((cv) => comparable(cv.name) === name) ||
      choices.some(
        (other, position) =>
          position < index && other.target !== 'skip' && comparable(other.name) === name
      );
    return repeated ? 'Another CV has this name' : undefined;
  });
}

export function isOverLimit(choices: Choice[], cvs: CVSummary[]): boolean {
  return finalCount(choices, cvs) > MAX_CVS;
}

export function toRestoreChoices(choices: Choice[]): RestoreChoice[] {
  return choices.flatMap(({ target, name }, index): RestoreChoice[] => {
    if (target === 'skip') return [];
    if (target === 'add') return [{ index, action: 'add', name: name.trim() }];
    return [{ index, action: 'replace', name: name.trim(), replace_cv_id: target }];
  });
}
